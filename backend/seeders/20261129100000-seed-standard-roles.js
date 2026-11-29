"use strict";
const { v4: uuidv4 } = require("uuid");

/**
 * The standard staff roles, next to the built-in "admin" role.
 *
 * A role is only created (with its permissions) when no role of that name exists,
 * so roles edited in Users → Roles are never overwritten when seeders run again.
 *
 * Note: what a user sees in the complaint list depends on their sector position
 * (sector head, or representative who can manage), not on these permissions alone.
 */
const STANDARD_ROLES = [
  {
    name: "Complaint Officer",
    description:
      "Receives new complaints: accepts or rejects them, assigns them to sectors and staff, and follows them up.",
    permissions: [
      "complaint:create", "complaint:read_own", "complaint:read_all",
      "complaint:accept", "complaint:assign", "complaint:update", "complaint:resolve",
      "complaint_categories:read", "sector:read",
      "feedback:read", "feedback:update",
      "dashboard:view",
    ],
  },
  {
    name: "Sector Head",
    description:
      "Leads a sector or department: handles its complaints, assigns them within the sector, resolves them and manages the sector representatives.",
    permissions: [
      "complaint:create", "complaint:read_own", "complaint:read_all",
      "complaint:accept", "complaint:assign", "complaint:update", "complaint:resolve",
      "sector:read",
      "sector_representative:read", "sector_representative:create", "sector_representative:update",
      "sector_representative:delete", "sector_representative:delegate", "sector_representative:relegate",
      "feedback:read",
      "dashboard:view",
    ],
  },
  {
    name: "Case Handler",
    description: "Works on the complaints assigned to them and records the resolution.",
    permissions: [
      "complaint:create", "complaint:read_own", "complaint:read_all",
      "complaint:update", "complaint:resolve",
      "dashboard:view",
    ],
  },
  {
    name: "Survey Manager",
    description: "Builds satisfaction surveys, opens and closes rounds, prints QR posters and reads results.",
    permissions: [
      "survey:manage", "survey:view_results",
      "complaint:create", "complaint:read_own",
      "dashboard:view",
    ],
  },
  {
    name: "Management Viewer",
    description: "Read-only view for management: dashboard, complaints, feedback, survey results and exports.",
    permissions: [
      "dashboard:view", "data:export",
      "complaint:read_all", "complaint:create", "complaint:read_own",
      "feedback:read",
      "survey:view_results",
    ],
  },
  {
    name: "Auditor",
    description: "Reads and exports the admin audit log. Must be an account without a sector.",
    permissions: ["audit_log:read", "audit_log:export", "dashboard:view"],
  },
];

module.exports = {
  STANDARD_ROLES,

  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    const now = new Date();
    const select = (sql, replacements) =>
      queryInterface.sequelize.query(sql, {
        type: Sequelize.QueryTypes.SELECT,
        replacements,
        transaction,
      });

    try {
      const permissions = await select("SELECT permission_id, resource, action FROM permissions");
      const permissionIds = new Map(
        permissions.map((p) => [`${p.resource}:${p.action}`, p.permission_id]),
      );

      for (const role of STANDARD_ROLES) {
        const [existing] = await select(
          "SELECT role_id FROM roles WHERE name = :name AND deleted_at IS NULL LIMIT 1",
          { name: role.name },
        );
        if (existing) {
          console.log(`Role "${role.name}" already exists, left as is`);
          continue;
        }

        const missing = role.permissions.filter((key) => !permissionIds.has(key));
        if (missing.length) {
          throw new Error(`Role "${role.name}": unknown permissions ${missing.join(", ")}`);
        }

        const roleId = uuidv4();
        await queryInterface.bulkInsert(
          "roles",
          [{
            role_id: roleId,
            name: role.name,
            description: role.description,
            is_active: true,
            created_at: now,
            updated_at: now,
          }],
          { transaction },
        );
        await queryInterface.bulkInsert(
          "role_permissions",
          role.permissions.map((key) => ({
            role_permission_id: uuidv4(),
            role_id: roleId,
            permission_id: permissionIds.get(key),
            is_active: true,
            created_at: now,
            updated_at: now,
          })),
          { transaction },
        );
        console.log(`Role "${role.name}" created with ${role.permissions.length} permissions`);
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const names = STANDARD_ROLES.map((r) => r.name);
    const [roles] = await queryInterface.sequelize.query(
      "SELECT role_id FROM roles WHERE name IN (:names)",
      { replacements: { names } },
    );
    const roleIds = roles.map((r) => r.role_id);
    if (!roleIds.length) return;
    await queryInterface.bulkDelete("user_roles", { role_id: roleIds });
    await queryInterface.bulkDelete("role_permissions", { role_id: roleIds });
    await queryInterface.bulkDelete("roles", { role_id: roleIds });
  },
};
