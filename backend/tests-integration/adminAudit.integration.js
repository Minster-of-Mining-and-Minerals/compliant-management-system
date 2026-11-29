"use strict";

// Run with ADMIN_AUDIT_TEST_DATABASE_URL pointing to an empty, migrated test database.
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { before, after, test } = require("node:test");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

if (!process.env.ADMIN_AUDIT_TEST_DATABASE_URL || process.env.NODE_ENV === "production") {
  throw new Error("An isolated admin audit test database is required.");
}
process.env.DATABASE_URL = process.env.ADMIN_AUDIT_TEST_DATABASE_URL;
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.PORT = "0";
process.env.SOCKET_PORT = "0";

const messages = [];
let mailUnavailable = false;
require("../utils/sendEmail").sendEmail = async (to, _subject, body) => {
  if (mailUnavailable) throw new Error("Test mail unavailable");
  messages.push({ to, body });
};

const { appServer, io } = require("../app");
const db = require("../models");

const originalPassword = "Original-staff-password-123";
let baseUrl;
let admin;
let staff;
let external;
let scopedAdmin;
let adminToken;
let staffToken;

const tokenFor = (user) => jwt.sign({ user_id: user.user_id }, process.env.JWT_SECRET, { expiresIn: "10m" });

async function request(method, path, { token, body } = {}) {
  const response = await fetch(baseUrl + path, {
    method,
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function createUser(label, userType, values = {}) {
  return db.User.create({
    full_name: label,
    email: `${label.toLowerCase().replaceAll(" ", ".")}@example.com`,
    user_type_id: userType.user_type_id,
    is_first_logged_in: false,
    password: await bcrypt.hash(originalPassword, 4),
    ...values,
  });
}

before(async () => {
  if (!appServer.listening) await new Promise((resolve) => appServer.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${appServer.address().port}/api`;
  assert.equal(await db.User.count(), 0, "The admin audit test database should be empty.");
  const internalType = await db.UserType.create({ name: "internal" });
  const externalType = await db.UserType.create({ name: "external" });
  admin = await createUser("Audit Admin", internalType);
  staff = await createUser("Audit Staff", internalType, {
    otp: "123456", otp_expiry: new Date(Date.now() + 600000),
  });
  external = await createUser("Audit External", externalType);
  const sector = await db.SectorNode.create({ name: "Test Sector", level: 1 });
  scopedAdmin = await createUser("Scoped Admin", internalType, { sector_node_id: sector.sector_node_id });
  const role = await db.Role.create({ name: "test_admin" });
  const permissions = [
    ["users", "read"], ["users", "update"], ["users", "delete"], ["users", "assign_role"],
    ["roles", "read"], ["roles", "create"], ["roles", "update"], ["roles", "delete"],
    ["roles", "assign_permission"], ["permissions", "update"],
    ["sector", "read"], ["sector", "create"], ["sector", "update"],
    ["survey", "manage"], ["survey", "view_results"],
  ];
  for (const [resource, action] of permissions) await db.Permission.create({ resource, action });
  for (const permission of await db.Permission.findAll()) {
    await db.RolePermission.create({ role_id: role.role_id, permission_id: permission.permission_id });
  }
  await db.UserRoles.bulkCreate([admin, scopedAdmin].map((user) => ({
    user_id: user.user_id, role_id: role.role_id,
  })));
  adminToken = tokenFor(admin);
  staffToken = tokenFor(staff);
});

after(async () => {
  await new Promise((resolve) => io.close(resolve));
  await new Promise((resolve) => appServer.close(resolve));
  await db.sequelize.close();
});

test("resets only eligible internal users, revokes sessions, and forces a password change", async () => {
  const path = `/users/${staff.user_id}/reset-password`;
  assert.equal((await request("POST", path)).status, 401);
  assert.equal((await request("POST", path, { token: staffToken })).status, 403);
  assert.equal((await request("POST", path, { token: tokenFor(scopedAdmin) })).status, 403);
  assert.equal((await request("POST", `/users/${external.user_id}/reset-password`, { token: adminToken })).status, 404);

  const result = await request("POST", path, { token: adminToken });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    success: true, email_delivered: true, message: "A temporary password has been sent by email.",
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, staff.email);
  const password = messages[0].body.match(/password is ([0-9a-f]{24})\./)?.[1];
  assert.ok(password);
  const resetAccount = await db.User.scope("withSecrets").findByPk(staff.user_id);
  assert.equal(resetAccount.otp, null);
  assert.equal(resetAccount.otp_expiry, null);
  assert.equal((await request("GET", "/auth/me/permissions", { token: staffToken })).status, 401);
  assert.equal((await request("POST", "/auth/login", { body: { email: staff.email, password: originalPassword } })).status, 401);

  const login = await request("POST", "/auth/login", { body: { email: staff.email, password } });
  assert.equal(login.status, 200);
  assert.equal(login.body.data.user.is_first_logged_in, true);
  assert.equal((await request("GET", "/auth/me/permissions", { token: login.body.token })).status, 403);
  const changed = await request("PUT", "/change-password", {
    token: login.body.token,
    body: { new_password: originalPassword, confirm_password: originalPassword, confirm_change: true },
  });
  assert.equal(changed.status, 200);
  assert.equal((await request("GET", "/auth/me/permissions", { token: login.body.token })).status, 401);

  const audit = await request("GET", `/admin-audit?action=password_reset&status=success&user=${staff.user_id}`, { token: adminToken });
  assert.equal(audit.status, 200);
  assert.equal(audit.body.data.length, 1);
  assert.equal(audit.body.data[0].actor_id, admin.user_id);
  assert.equal(audit.body.data[0].target_id, staff.user_id);
  assert.deepEqual(audit.body.data[0].details, {});
  assert.ok(!JSON.stringify(audit.body).includes(password));
});

test("preserves the old credential if auditing fails and reports an email failure after a committed reset", async () => {
  const path = `/users/${staff.user_id}/reset-password`;
  const before = await db.User.scope("withSecrets").findByPk(staff.user_id);
  db.AdminAuditEvent.addHook("beforeCreate", "test-failure", () => { throw new Error("Test audit save failure"); });
  try {
    assert.equal((await request("POST", path, { token: adminToken })).status, 500);
  } finally {
    db.AdminAuditEvent.removeHook("beforeCreate", "test-failure");
  }
  const unchanged = await db.User.scope("withSecrets").findByPk(staff.user_id);
  assert.equal(unchanged.password, before.password);
  assert.equal(unchanged.session_version, before.session_version);
  assert.equal(messages.length, 1);

  mailUnavailable = true;
  try {
    const result = await request("POST", path, { token: adminToken });
    assert.equal(result.status, 200);
    assert.equal(result.body.email_delivered, false);
    assert.equal(await db.AdminAuditEvent.count({ where: { action: "password_reset", status: "success" } }), 2);
  } finally {
    mailUnavailable = false;
  }
});

test("records account, role and permission changes and protects audit access", async () => {
  assert.equal((await request("GET", "/admin-audit")).status, 401);
  assert.equal((await request("GET", "/admin-audit", { token: tokenFor(scopedAdmin) })).status, 403);
  const currentStaffToken = jwt.sign({
    user_id: staff.user_id,
    session_version: (await db.User.findByPk(staff.user_id)).session_version,
  }, process.env.JWT_SECRET);
  assert.equal((await request("GET", "/admin-audit", { token: currentStaffToken })).status, 403);
  assert.equal((await request("GET", "/admin-audit?from=2026-02-30", { token: adminToken })).status, 400);

  const permission = await db.Permission.create({ resource: "test_resource", action: "read" });
  const role = await request("POST", "/roles", {
    token: adminToken,
    body: { name: "Audit Test Role", description: "Initial role", permission_ids: [permission.permission_id] },
  });
  assert.equal(role.status, 201);
  const roleId = role.body.data.role_id;
  assert.equal((await request("PUT", `/roles/${roleId}`, {
    token: adminToken, body: { permission_ids: [] },
  })).status, 200);
  assert.equal((await request("POST", "/user-roles/assign", {
    token: adminToken, body: { user_id: staff.user_id, role_ids: [roleId] },
  })).status, 200);
  assert.equal((await request("PUT", `/users/${staff.user_id}`, {
    token: adminToken, body: { is_active: false, role_ids: [] },
  })).status, 200);
  assert.equal((await request("PATCH", `/users/${staff.user_id}/toggle-status`, {
    token: adminToken, body: { is_active: true },
  })).status, 200);
  assert.equal((await request("DELETE", `/roles/${roleId}`, { token: adminToken })).status, 200);
  assert.equal((await request("PUT", `/permissions/deactivate/${permission.permission_id}`, { token: adminToken })).status, 200);
  const today = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Africa/Addis_Ababa",
  }).format(new Date());
  const log = await request("GET", `/admin-audit?from=${today}&through=${today}`, { token: adminToken });
  assert.equal(log.status, 200);
  const actions = log.body.data.map((event) => event.action);
  for (const action of ["user_roles_changed", "user_deactivated", "user_activated", "role_created", "role_updated", "role_deactivated", "permission_deactivated"]) {
    assert.ok(actions.includes(action), action);
  }
  assert.equal(log.body.data.find((event) => event.action === "role_updated").details.removed[0], "test_resource:read");
  const search = await request("GET", "/admin-audit?user=Audit%20Staff", { token: adminToken });
  assert.ok(search.body.data.length > 0);
  assert.ok(search.body.data.every((event) => event.target_id === staff.user_id));
});

test("uses server filters, complete metrics, and sortable resource histories", async () => {
  const form = await request("POST", "/surveys", {
    token: adminToken,
    body: { title: "Audit Form", code: "audit_form", audience: "internal" },
  });
  assert.equal(form.status, 201, JSON.stringify(form.body));
  const formId = form.body.data.survey_id;
  assert.equal((await request("PATCH", `/surveys/${formId}`, {
    token: adminToken, body: { title: "Audit Form Updated" },
  })).status, 200);
  const round = await request("POST", `/surveys/${formId}/rounds`, { token: adminToken, body: { name: "Audit Collection" } });
  assert.equal(round.status, 201, JSON.stringify(round.body));
  const roundId = round.body.data.round_id;
  assert.equal((await request("PATCH", `/surveys/rounds/${roundId}/status`, {
    token: adminToken, body: { status: "open" },
  })).status, 200);
  assert.equal((await request("POST", `/surveys/${formId}/stop-collecting`, { token: adminToken })).status, 200);
  const department = await request("POST", "/sector-nodes", { token: adminToken, body: { name: "Audit Department", level: 1 } });
  assert.equal(department.status, 201, JSON.stringify(department.body));
  const departmentId = department.body.data.sector_node_id;
  assert.equal((await request("PUT", `/sector-nodes/${departmentId}`, {
    token: adminToken, body: { name: "Renamed Audit Department" },
  })).status, 200);
  assert.equal((await request("PUT", `/sector-nodes/${departmentId}`, {
    token: adminToken, body: { description: "Audit boundary description" },
  })).status, 200);

  const filtered = await request("POST", "/admin-audit/query", {
    token: adminToken, body: { targetType: "form", targetId: formId, sort: "oldest", pageSize: "10", q: "Audit Form" },
  });
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.metrics.total, 2);
  assert.deepEqual(filtered.body.data.map((event) => event.action), ["form_created", "form_updated"]);
  assert.deepEqual(filtered.body.data[1].details.changes, [{ field: "title", before: "Audit Form", after: "Audit Form Updated" }]);
  const eventId = filtered.body.data[1].event_id;
  const detail = await request("GET", `/admin-audit/${eventId}`, { token: adminToken });
  assert.equal(detail.body.data.resource_url, `/survey-admin/${formId}`);
  assert.equal(detail.body.data.source, "admin_api");
  assert.ok(detail.body.data.request_id);
  assert.deepEqual(detail.body.data.actor_roles, ["test_admin"]);

  for (const [targetType, targetId, expected] of [["department", departmentId, 3], ["round", roundId, 3]]) {
    const history = await request("POST", "/admin-audit/query", { token: adminToken, body: { targetType, targetId } });
    assert.equal(history.status, 200);
    assert.equal(history.body.metrics.total, expected);
    assert.doesNotMatch(JSON.stringify(history.body.data), /Audit boundary description/);
  }
  const first = await request("GET", "/admin-audit?pageSize=10", { token: adminToken });
  const second = await request("GET", "/admin-audit?pageSize=10&page=2", { token: adminToken });
  assert.equal(first.body.data.length, 10);
  assert.ok(first.body.metrics.total > first.body.data.length);
  assert.deepEqual(first.body.metrics, second.body.metrics);
  assert.ok(!second.body.data.some((event) => first.body.data.find((row) => row.event_id === event.event_id)));
  assert.ok(first.body.metrics.security > 0);
  assert.ok(first.body.metrics.failed > 0);
  assert.ok(first.body.metrics.today > 0);
  assert.equal((await request("POST", "/admin-audit/query", {
    token: adminToken, body: { source: "unknown", q: "%_not_found" },
  })).body.metrics.total, 0);
});

test("protects and audits CSV exports, and strips unrestricted metadata", async () => {
  const role = await db.Role.create({ name: "audit_reader" });
  const read = await db.Permission.findOne({ where: { resource: "audit_log", action: "read" } });
  await db.RolePermission.create({ role_id: role.role_id, permission_id: read.permission_id });
  const type = await db.UserType.findOne({ where: { name: "internal" } });
  const reader = await createUser("Audit Reader", type);
  await db.UserRoles.create({ user_id: reader.user_id, role_id: role.role_id });
  const readerToken = tokenFor(reader);
  assert.equal((await request("POST", "/admin-audit/export", { token: readerToken, body: { scope: "matching" } })).status, 403);
  assert.equal((await request("GET", `/admin-audit?user=${staff.user_id}`, { token: readerToken })).status, 403);

  const record = await db.AdminAuditEvent.create({
    action: "role_created", actor_id: admin.user_id, actor_name: admin.full_name, target_type: "role",
    target_id: role.role_id, target_name: "=2+2", details: { token: "RESTRICTED_VALUE", added: ["users:read"] },
  });
  const result = await request("GET", `/admin-audit/${record.event_id}`, { token: readerToken });
  assert.equal(result.status, 200);
  assert.equal(result.body.data.resource_url, null);
  assert.deepEqual(result.body.data.details, { added: ["users:read"] });

  const file = await fetch(baseUrl + "/admin-audit/export", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ scope: "matching", q: "=2+2", action: "role_created" }),
  });
  assert.equal(file.status, 200);
  const csv = await file.text();
  assert.match(csv, /'=2\+2/);
  assert.doesNotMatch(csv, /RESTRICTED_VALUE|request_id|actor_id/);
  const exports = await request("GET", "/admin-audit?category=exports&status=success", { token: adminToken });
  assert.equal(exports.body.data[0].details.export_count, 1);
  assert.equal(exports.body.data[0].details.export_scope, "matching");
});
