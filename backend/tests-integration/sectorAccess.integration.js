"use strict";

/**
 * Who can change base data: complaint categories, sectors, sector
 * representatives, and who can read the staff list.
 *
 * Needs a fresh, seeded test database (standard roles, sectors and the sample
 * staff accounts):
 *
 *   npm run test:integration:sectors
 */

const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { before, after, describe, test } = require("node:test");
const jwt = require("jsonwebtoken");
const { v4: uuid } = require("uuid");

if (!process.env.TEST_DATABASE_URL || process.env.NODE_ENV === "production") {
  throw new Error("Run with npm run test:integration:sectors (needs a seeded test database).");
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.PORT = "0";
process.env.SOCKET_PORT = "0";
require("../utils/sendEmail").sendEmail = async () => true; // never send mail from tests

const { appServer, io } = require("../app");
const db = require("../models");

const SECTOR = {
  centralAdmin: "c991de46-1e0c-4027-8152-deadc08abd2d",
  mom: "2c5ede6b-142b-4db7-847a-77d34a89c0ef",
  gie: "c1934d0d-b316-406f-a599-e6282b08ad4b",
  midi: "d222bb63-c832-4889-89ae-cdf8a09b5cdb",
};

let baseUrl;
const users = {}; // short name -> user_id
const token = {}; // short name -> bearer token

const call = async (method, path, { as, body } = {}) => {
  const res = await fetch(baseUrl + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(as ? { authorization: `Bearer ${token[as]}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, json };
};

const select = (sql, replacements = {}) =>
  db.sequelize.query(sql, { replacements, type: db.sequelize.QueryTypes.SELECT });

before(async () => {
  if (!appServer.listening) await new Promise((resolve) => appServer.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${appServer.address().port}/api`;

  for (const u of await select("SELECT user_id, email FROM users")) {
    const name = u.email.replace(/@gmail\.com$/, "").replace(/^mom\./, "");
    users[name] = u.user_id;
  }
  assert.ok(users.admin && users["head.gie"] && users["handler.gie"], "seeded sample accounts are missing");

  // One extra GIE staff member with no role, to be appointed in the tests
  const [internal] = await select("SELECT user_type_id FROM user_types WHERE name = 'internal'");
  users["staff.gie"] = uuid();
  await db.sequelize.query(
    `INSERT INTO users (user_id, user_type_id, sector_node_id, full_name, email, password,
       is_first_logged_in, is_active, session_version, created_at, updated_at)
     VALUES (:id, :type, :gie, 'GIE Staff Member', 'staff.gie@example.com', 'x', false, true, 0, now(), now())`,
    { replacements: { id: users["staff.gie"], type: internal.user_type_id, gie: SECTOR.gie } },
  );

  for (const [name, id] of Object.entries(users)) {
    token[name] = jwt.sign({ user_id: id }, process.env.JWT_SECRET, { expiresIn: "10m" });
  }
});

after(async () => {
  await new Promise((resolve) => io.close(resolve));
  await new Promise((resolve) => appServer.close(resolve));
  await db.sequelize.close();
});

describe("complaint categories", () => {
  test("anyone can read them (the public complaint form lists them)", async () => {
    assert.equal((await call("GET", "/complaint-categories")).status, 200);
  });

  test("changes need a signed-in user", async () => {
    const [category] = await select("SELECT category_id FROM complaint_categories LIMIT 1");
    const id = category.category_id;
    assert.equal((await call("POST", "/complaint-categories", { body: { name: "Anonymous" } })).status, 401);
    assert.equal((await call("PUT", `/complaint-categories/${id}`, { body: { name: "Changed" } })).status, 401);
    assert.equal((await call("PATCH", `/complaint-categories/${id}/toggle-status`)).status, 401);
    assert.equal((await call("DELETE", `/complaint-categories/${id}`)).status, 401);
  });

  test("changes need the matching permission", async () => {
    const res = await call("POST", "/complaint-categories", { as: "officer", body: { name: "Officer category" } });
    assert.equal(res.status, 403);
  });

  test("an administrator can add and remove one", async () => {
    const created = await call("POST", "/complaint-categories", {
      as: "admin", body: { name: `Test category ${Date.now()}`, description: "from tests", type: "external" },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const id = created.json.data.category_id;
    assert.equal((await call("DELETE", `/complaint-categories/${id}`, { as: "admin" })).status, 200);
  });
});

describe("staff list", () => {
  test("is closed to visitors who are not signed in", async () => {
    assert.equal((await call("GET", "/users")).status, 401);
    assert.equal((await call("GET", `/users/${users.admin}`)).status, 401);
  });

  test("is open to user managers and to staff who assign complaints", async () => {
    assert.equal((await call("GET", "/users", { as: "admin" })).status, 200);
    assert.equal((await call("GET", "/users", { as: "officer" })).status, 200);
    assert.equal((await call("GET", "/users", { as: "handler.gie" })).status, 403);
  });

  test("one record is open to that user and to user managers only", async () => {
    assert.equal((await call("GET", `/users/${users["handler.gie"]}`, { as: "handler.gie" })).status, 200);
    assert.equal((await call("GET", `/users/${users.admin}`, { as: "handler.gie" })).status, 403);
    assert.equal((await call("GET", `/users/${users["handler.gie"]}`, { as: "admin" })).status, 200);
  });

  test("a sector head sees the staff of their own sector", async () => {
    const res = await call("GET", `/sector-nodes/users/${SECTOR.gie}`, { as: "head.gie" });
    assert.equal(res.status, 200);
    const ids = res.json.data.users.map((u) => u.user_id);
    assert.ok(ids.includes(users["handler.gie"]) && ids.includes(users["staff.gie"]));
    assert.ok(!ids.includes(users["handler.midi"]));
    assert.equal(res.json.data.users[0].password, undefined);
    assert.equal((await call("GET", `/sector-nodes/users/${SECTOR.gie}`, { as: "handler.gie" })).status, 403);
  });
});

describe("sector representatives", () => {
  let repId;

  test("staff without the permission cannot appoint anyone, themselves included", async () => {
    const res = await call("POST", "/sector-representatives", {
      as: "handler.gie",
      body: { sector_node_id: SECTOR.centralAdmin, user_id: users["handler.gie"], can_manage: true },
    });
    assert.equal(res.status, 403);
  });

  test("a sector head cannot appoint in another sector", async () => {
    const res = await call("POST", "/sector-representatives", {
      as: "head.gie", body: { sector_node_id: SECTOR.midi, user_id: users["staff.gie"], can_manage: false },
    });
    assert.equal(res.status, 403);
  });

  test("a sector head cannot appoint themselves or staff from another sector", async () => {
    const self = await call("POST", "/sector-representatives", {
      as: "head.gie", body: { sector_node_id: SECTOR.gie, user_id: users["head.gie"], can_manage: true },
    });
    assert.equal(self.status, 403);
    const outsider = await call("POST", "/sector-representatives", {
      as: "head.gie", body: { sector_node_id: SECTOR.gie, user_id: users["handler.midi"], can_manage: false },
    });
    assert.equal(outsider.status, 403);
  });

  test("a sector head appoints, delegates, relegates and removes staff of their own sector", async () => {
    const created = await call("POST", "/sector-representatives", {
      as: "head.gie", body: { sector_node_id: SECTOR.gie, user_id: users["staff.gie"], can_manage: false },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    repId = created.json.data.representative_id;

    const delegated = await call("PUT", `/sector-representatives/${repId}`, { as: "head.gie", body: { can_manage: true } });
    assert.equal(delegated.status, 200, JSON.stringify(delegated.json));
    const relegated = await call("PUT", `/sector-representatives/${repId}`, { as: "head.gie", body: { can_manage: false } });
    assert.equal(relegated.status, 200, JSON.stringify(relegated.json));
  });

  test("another sector's head cannot change or remove that appointment", async () => {
    assert.equal((await call("PUT", `/sector-representatives/${repId}`, { as: "head.mom", body: { can_manage: true } })).status, 403);
    assert.equal((await call("DELETE", `/sector-representatives/${repId}`, { as: "head.mom" })).status, 403);
  });

  test("a representative cannot change their own appointment", async () => {
    const [own] = await select(
      "SELECT representative_id FROM sector_representatives WHERE user_id = :id AND is_active",
      { id: users["handler.gie"] },
    );
    const res = await call("PUT", `/sector-representatives/${own.representative_id}`, {
      as: "handler.gie", body: { can_manage: true },
    });
    assert.equal(res.status, 403);
  });

  test("the sector head removes the appointment", async () => {
    assert.equal((await call("DELETE", `/sector-representatives/${repId}`, { as: "head.gie" })).status, 200);
  });

  test("reading a sector's representatives needs the permission", async () => {
    assert.equal((await call("GET", `/sector-representatives/sector/${SECTOR.gie}`, { as: "head.gie" })).status, 200);
    assert.equal((await call("GET", `/sector-representatives/sector/${SECTOR.gie}`, { as: "handler.gie" })).status, 403);
  });

  test("cleaning up expired appointments is for organization-wide administrators", async () => {
    assert.equal((await call("POST", "/sector-representatives/clean-expired", { as: "head.gie" })).status, 403);
    assert.equal((await call("POST", "/sector-representatives/clean-expired", { as: "admin" })).status, 200);
  });
});

describe("sectors", () => {
  const editorRoleId = uuid();

  before(async () => {
    // Give the GIE head an extra role that can edit sectors, to test the sector scope
    const [perm] = await select("SELECT permission_id FROM permissions WHERE resource = 'sector' AND action = 'update'");
    await db.sequelize.query(
      `INSERT INTO roles (role_id, name, is_active, created_at, updated_at) VALUES (:id, 'Test sector editor', true, now(), now());
       INSERT INTO role_permissions (role_permission_id, role_id, permission_id, is_active, created_at, updated_at)
         VALUES (:rp, :id, :perm, true, now(), now());
       INSERT INTO user_roles (user_role_id, user_id, role_id, assigned_by, assigned_at, is_active, created_at, updated_at)
         VALUES (:ur, :user, :id, :admin, now(), true, now(), now());`,
      { replacements: { id: editorRoleId, rp: uuid(), ur: uuid(), perm: perm.permission_id, user: users["head.gie"], admin: users.admin } },
    );
  });

  test("a sector head without the edit permission cannot edit their sector", async () => {
    assert.equal((await call("PUT", `/sector-nodes/${SECTOR.mom}`, { as: "head.mom", body: { name: "Renamed" } })).status, 403);
  });

  test("with the edit permission, only sectors they manage, and never the head or parent", async () => {
    const own = await call("PUT", `/sector-nodes/${SECTOR.gie}`, { as: "head.gie", body: { description: "Edited by its head" } });
    assert.equal(own.status, 200, JSON.stringify(own.json));
    assert.equal((await call("PUT", `/sector-nodes/${SECTOR.midi}`, { as: "head.gie", body: { description: "x" } })).status, 403);
    assert.equal((await call("PUT", `/sector-nodes/${SECTOR.gie}`, { as: "head.gie", body: { head_id: users["staff.gie"] } })).status, 403);
    assert.equal((await call("PUT", `/sector-nodes/${SECTOR.gie}`, { as: "head.gie", body: { parent_id: SECTOR.mom } })).status, 403);
  });

  test("an organization-wide administrator can still change the head", async () => {
    const res = await call("PUT", `/sector-nodes/${SECTOR.gie}`, { as: "admin", body: { head_id: users["head.gie"] } });
    assert.equal(res.status, 200, JSON.stringify(res.json));
  });
});
