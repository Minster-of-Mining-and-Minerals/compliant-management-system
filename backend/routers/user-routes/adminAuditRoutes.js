const express = require("express");
const { Op, cast, col, fn, literal, where: sqlWhere } = require("sequelize");
const { validate: isUuid } = require("uuid");
const { AdminAuditEvent, User, Role, Permission, Survey, SurveyRound, SectorNode } = require("../../models");
const { authenticateToken, checkPermission, requireGlobalAdmin } = require("../../middlewares/authMiddleware");
const { actions, definitions, statuses, targetTypes, safeDetails, recordAdminEvent, watchAuditFailures } = require("../../services/adminAuditService");
const { SYSTEM_TIMEZONE } = require("../../utils/dateTime");
const { escapeCsv } = require("../../utils/csv");

const router = express.Router();
const pageSizes = [10, 25, 50, 100];
const exportLimit = 5000;
const resources = {
  user: { model: User, permission: ["users:read"], path: "/users/list" },
  role: { model: Role, permission: ["roles:read"], path: "/users/roles", activeOnly: true },
  permission: { model: Permission, permission: ["permissions:read"] },
  form: { model: Survey, permission: ["survey:manage", "survey:view_results"], path: "/survey-admin" },
  round: { model: SurveyRound, permission: ["survey:view_results"], path: "/survey-admin/results" },
  department: {
    model: SectorNode, permission: ["sector:read"], path: "/basedata/sectors",
    linkRequires: ["sector:update", "complaint_categories:read", "complaint_categories:update"],
  },
};
const canReadResource = (actor, type) =>
  resources[type]?.permission.some((permission) => actor.permissions.includes(permission));

function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return null;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value + "T") ? date : null;
}

const localMidnight = (date) => fn("timezone", SYSTEM_TIMEZONE, cast(date.toISOString().split("T")[0].replace(/^\+0*/, ""), "timestamp"));
const textMatch = (name) => ({ [Op.iLike]: "%" + name.replace(/[\\%_]/g, "\\$&") + "%" });
const list = (key) => [...new Set(Object.values(definitions).map((definition) => definition[key]))];

function filters(query, actor) {
  const {
    q, user, actor: performedBy, from, through, action, category, module, status, severity,
    department, targetType, targetId, requestId, source, sort = "newest", page = "1", pageSize = "25",
  } = query;
  const start = parseDate(from);
  const end = parseDate(through);
  const allowed = (value, values) => value === undefined || values.includes(value);
  const id = (value) => value === undefined || isUuid(value);
  const shortText = (value) => value === undefined || (typeof value === "string" && value.length <= 100);
  if (![q, user, performedBy].every(shortText) ||
    ![department, targetId, requestId].every(id) ||
    (from !== undefined && !start) || (through !== undefined && !end) || (start && end && start > end) ||
    !allowed(action, actions) || !allowed(category, list("category")) ||
    !allowed(module, list("module")) || !allowed(status, statuses) ||
    !allowed(severity, list("severity")) || !allowed(targetType, targetTypes) ||
    !allowed(source, ["admin_api", "unknown"]) || !["newest", "oldest"].includes(sort) ||
    typeof pageSize !== "string" || !pageSizes.includes(Number(pageSize)) ||
    typeof page !== "string" || !/^[1-9]\d{0,5}$/.test(page) || (targetId && !targetType)) {
    return { error: 400 };
  }
  if ((targetId && !canReadResource(actor, targetType)) ||
    (user && isUuid(user) && !canReadResource(actor, "user"))) return { error: 403 };

  const where = {};
  const and = [];
  if (action || category || module || severity) {
    where.action = actions.filter((name) => {
      const label = definitions[name];
      return (!action || name === action) && (!category || label.category === category) &&
        (!module || label.module === module) && (!severity || label.severity === severity);
    });
  }
  if (start || end) {
    where.created_at = {};
    if (start) where.created_at[Op.gte] = localMidnight(start);
    if (end) {
      end.setUTCDate(end.getUTCDate() + 1);
      where.created_at[Op.lt] = localMidnight(end);
    }
  }
  if (q?.trim()) {
    const value = q.trim();
    const match = textMatch(value);
    const matches = [{ actor_name: match }, { target_name: match }, { action: match },
      sqlWhere(fn("replace", col("action"), "_", " "), match)];
    if (isUuid(value)) matches.push({ event_id: value }, { target_id: value }, { actor_id: value }, { request_id: value });
    and.push({ [Op.or]: matches });
  }
  if (user?.trim()) {
    const value = user.trim();
    const match = textMatch(value);
    and.push({ [Op.or]: isUuid(value)
      ? [{ actor_id: value }, { target_id: value, target_type: "user" }]
      : [{ actor_name: match }, { target_name: match, target_type: "user" }] });
  }
  if (performedBy?.trim()) {
    const value = performedBy.trim();
    Object.assign(where, isUuid(value) ? { actor_id: value } : { actor_name: textMatch(value) });
  }
  if (status) where.status = status;
  if (department) where.actor_department_id = department;
  if (targetType) where.target_type = targetType;
  if (targetId) where.target_id = targetId;
  if (requestId) where.request_id = requestId;
  if (source) where.source = source === "unknown" ? null : source;
  if (and.length) where[Op.and] = and;
  const size = Number(pageSize);
  const order = sort === "oldest" ? "ASC" : "DESC";
  return { where, order: [["created_at", order], ["event_id", order]], size, offset: (Number(page) - 1) * size };
}

function formatEvent(row) {
  const {
    event_id, action, actor_id, actor_name, actor_roles, actor_department_id, actor_department_name,
    target_type, target_id, target_name, status, source, request_id, created_at, details,
  } = row.get({ plain: true });
  return {
    event_id, action, actor_id, actor_name, actor_roles, actor_department_id, actor_department_name,
    target_type, target_id, target_name, status, source, request_id, created_at,
    ...(definitions[action] ?? { category: "administrative", module: "audit", severity: "information" }),
    details: safeDetails(details),
  };
}

const securityList = actions.filter((action) => definitions[action].category === "security");
const securityCount = literal("COUNT(*) FILTER (WHERE action IN (" + securityList.map((action) => "'" + action + "'").join(",") + "))");
const statusCount = literal("COUNT(*) FILTER (WHERE status = 'failed')");
const todayCount = literal("COUNT(*) FILTER (WHERE created_at >= date_trunc('day', CURRENT_TIMESTAMP, " +
  AdminAuditEvent.sequelize.escape(SYSTEM_TIMEZONE) + "))");
const rejectFilters = (res, status) => res.status(status).json({ success: false, message: "Audit filters are invalid or outside your access." });
const readAudit = [authenticateToken, checkPermission("audit_log", "read"), requireGlobalAdmin];
router.use((_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });

const getEvents = async (req, res) => {
  const query = filters((req.method === "POST" ? req.body : req.query) ?? {}, req.user);
  if (query.error) return rejectFilters(res, query.error);
  const { where, order, size, offset } = query;
  const [rows, counts] = await Promise.all([
    AdminAuditEvent.findAll({ where, order, limit: size, offset }),
    AdminAuditEvent.findOne({
      where, raw: true,
      attributes: [[fn("COUNT", literal("*")), "total"], [todayCount, "today"], [securityCount, "security"], [statusCount, "failed"]],
    }),
  ]);
  const metrics = Object.fromEntries(Object.entries(counts).map(([name, count]) => [name, Number(count)]));
  return res.json({ data: rows.map(formatEvent), metrics, totalPages: Math.ceil(metrics.total / size), definitions, exportLimit });
};
router.get("/", ...readAudit, getEvents);
router.post("/query", ...readAudit, getEvents);

const exportTarget = (req) => ({ type: "audit_log", id: req.user.requestId, name: "" });
router.post("/export", ...readAudit, watchAuditFailures("audit_exported", exportTarget),
  checkPermission("audit_log", "export"), async (req, res) => {
    const body = req.body ?? {};
    const query = filters(body, req.user);
    if (query.error) return rejectFilters(res, query.error);
    const { scope } = body;
    if (!["page", "matching"].includes(scope)) return rejectFilters(res, 400);
    const rows = await AdminAuditEvent.findAll({
      where: query.where, order: query.order, limit: scope === "page" ? query.size : exportLimit + 1,
      offset: scope === "page" ? query.offset : 0,
    });
    if (rows.length > exportLimit) return res.status(422).json({ code: "AUDIT_EXPORT_LIMIT" });
    const fields = ["event_id", "created_at", "action", "module", "category", "status", "severity", "actor_name", "target_type", "target_name"];
    const csv = [fields.join(","), ...rows.map((row) => {
      const event = formatEvent(row);
      return fields.map((field) => escapeCsv(field === "created_at" ? event.created_at.toISOString() : event[field])).join(",");
    })].join("\r\n");
    await recordAdminEvent(req.user, "audit_exported", exportTarget(req), undefined, {
      export_count: rows.length, export_scope: scope,
    });
    return res.attachment("audit-logs.csv").type("text/csv; charset=utf-8").send("\ufeff" + csv);
  });

router.get("/:id", ...readAudit, async (req, res) => {
  const row = isUuid(req.params.id) && await AdminAuditEvent.findByPk(req.params.id);
  if (!row) return res.status(404).json({ success: false, message: "Audit event not found." });
  const event = formatEvent(row);
  const resource = resources[event.target_type];
  let resourceUrl = null;
  if (event.status === "success" && resource?.path && canReadResource(req.user, event.target_type) &&
      (!resource.linkRequires || resource.linkRequires.every((permission) => req.user.permissions.includes(permission)))) {
    const target = await resource.model.findByPk(event.target_id);
    if (target && (!resource.activeOnly || target.is_active)) resourceUrl = resource.path + "/" + event.target_id;
  }
  return res.json({ data: { ...event, resource_url: resourceUrl } });
});

module.exports = router;
