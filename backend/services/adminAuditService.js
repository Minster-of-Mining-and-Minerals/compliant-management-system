const { AdminAuditEvent, SectorNode } = require("../models");

const definitions = {
  password_reset: { category: "security", module: "accounts", severity: "warning" },
  password_changed: { category: "security", module: "accounts", severity: "information" },
  user_activated: { category: "administrative", module: "accounts", severity: "information" },
  user_deactivated: { category: "administrative", module: "accounts", severity: "warning" },
  user_roles_changed: { category: "security", module: "access", severity: "warning" },
  role_created: { category: "administrative", module: "access", severity: "information" },
  role_updated: { category: "security", module: "access", severity: "warning" },
  role_deactivated: { category: "security", module: "access", severity: "warning" },
  permission_activated: { category: "security", module: "access", severity: "warning" },
  permission_deactivated: { category: "security", module: "access", severity: "critical" },
  form_created: { category: "data", module: "surveys", severity: "information" },
  form_updated: { category: "data", module: "surveys", severity: "information" },
  form_published: { category: "data", module: "surveys", severity: "information" },
  form_status_changed: { category: "data", module: "surveys", severity: "information" },
  round_created: { category: "data", module: "surveys", severity: "information" },
  round_status_changed: { category: "data", module: "surveys", severity: "information" },
  department_created: { category: "data", module: "organization", severity: "information" },
  department_updated: { category: "data", module: "organization", severity: "information" },
  department_status_changed: { category: "data", module: "organization", severity: "warning" },
  audit_exported: { category: "exports", module: "audit", severity: "information" },
};
const actions = Object.keys(definitions);
const targetTypes = ["user", "role", "permission", "form", "round", "department", "audit_log"];
const statuses = ["success", "failed", "denied"];

// Snapshots are built from explicit field lists. Keep the same allowlist on read for older records.
const changeFields = ["name", "name_am", "title", "title_am", "audience", "active", "status", "version", "parent_id", "head_id", "level"];
const snapshotValue = (value) => value === null || typeof value === "boolean" ||
  typeof value === "number" || typeof value === "string";

function safeDetails(details = {}) {
  if (!details || typeof details !== "object") return {};
  const output = {};
  for (const key of ["added", "removed"]) {
    if (Array.isArray(details[key])) output[key] = details[key].filter((value) => typeof value === "string");
  }
  if (typeof details.previous_name === "string") output.previous_name = details.previous_name;
  if (typeof details.description_changed === "boolean") output.description_changed = details.description_changed;
  if (Number.isSafeInteger(details.export_count)) output.export_count = details.export_count;
  if (["page", "matching"].includes(details.export_scope)) output.export_scope = details.export_scope;
  if (["forbidden", "rejected", "server_error"].includes(details.failure)) output.failure = details.failure;
  if (Array.isArray(details.changes)) {
    output.changes = details.changes.filter((item) =>
      item && changeFields.includes(item.field) && snapshotValue(item.before) && snapshotValue(item.after))
      .map(({ field, before, after }) => ({ field, before, after }));
  }
  return output;
}

async function recordAdminEvent(actor, action, target, transaction, details = {}, status = "success") {
  const department = actor.department_id && await SectorNode.findByPk(actor.department_id, {
    attributes: ["name"], transaction,
  });
  return AdminAuditEvent.create({
    actor_id: actor.user_id,
    actor_name: actor.full_name,
    actor_roles: actor.roles ?? null,
    actor_department_id: actor.department_id ?? null,
    actor_department_name: department?.name ?? null,
    request_id: actor.requestId ?? null,
    source: "admin_api",
    status,
    action,
    target_type: target.type,
    target_id: target.id,
    target_name: target.name,
    details: safeDetails(details),
  }, { transaction });
}

function recordUserEvent(actor, action, user, transaction, details) {
  if (action === "user_activated" || action === "user_deactivated") {
    details = { changes: [{ field: "active", before: !user.is_active, after: user.is_active }] };
  }
  return recordAdminEvent(actor, action, {
    type: "user", id: user.user_id, name: user.full_name,
  }, transaction, details);
}

function describeChanges(before, after) {
  return {
    added: after.filter((value) => !before.includes(value)),
    removed: before.filter((value) => !after.includes(value)),
  };
}

function fieldChanges(before, after) {
  return Object.keys(after)
    .filter((field) => before[field] !== after[field])
    .map((field) => ({ field, before: before[field] ?? null, after: after[field] ?? null }));
}

function watchAuditFailures(action, targetFor) {
  return (req, res, next) => {
    const target = req.user && targetFor(req);
    res.once("finish", () => {
      if (!target || res.statusCode < 400) return;
      const status = res.statusCode === 403 ? "denied" : "failed";
      const failure = status === "denied" ? "forbidden" : res.statusCode >= 500 ? "server_error" : "rejected";
      recordAdminEvent(req.user, action, target, undefined, { failure }, status)
        .catch((error) => console.error("Could not record audit outcome:", error.name));
    });
    next();
  };
}

module.exports = {
  actions, definitions, targetTypes, statuses, safeDetails,
  recordAdminEvent, recordUserEvent, describeChanges, fieldChanges, watchAuditFailures,
};
