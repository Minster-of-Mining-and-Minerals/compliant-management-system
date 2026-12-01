"use strict";
const { v4: uuidv4 } = require("uuid");

module.exports = {
  async up(queryInterface, Sequelize) {
    const now = new Date();

    const permissions = [
      // Dashboard Access
      { resource: "dashboard", action: "view" },

      // User Management
      { resource: "users", action: "create" },
      { resource: "users", action: "read" },
      { resource: "users", action: "update" },
      { resource: "users", action: "delete" },
      { resource: "users", action: "assign_role" },

      // Permission Management
      { resource: "permissions", action: "read" },
      { resource: "permissions", action: "update" },

      // Role Management
      { resource: "roles", action: "create" },
      { resource: "roles", action: "read" },
      { resource: "roles", action: "update" },
      { resource: "roles", action: "delete" },
      { resource: "roles", action: "assign_permission" },

      // Organization Management
      { resource: "sector", action: "create" },
      { resource: "sector", action: "read" },
      { resource: "sector", action: "update" },
      { resource: "sector", action: "delete" },

      // Represenatative Management
      { resource: "sector_representative", action: "create" },
      { resource: "sector_representative", action: "read" },
      { resource: "sector_representative", action: "update" },
      { resource: "sector_representative", action: "delete" },
      { resource: "sector_representative", action: "relegate" },
      { resource: "sector_representative", action: "delegate" },
      { resource: "sector_head", action: "relegate" },
      { resource: "sector_head", action: "delegate" },
      { resource: "sector_head", action: "update" },

      // Complaint Management
      { resource: "complaint", action: "create" },
      { resource: "complaint", action: "update" },
      { resource: "complaint", action: "delete" },
      { resource: "complaint", action: "assign" },
      { resource: "complaint", action: "accept" },
      { resource: "complaint", action: "resolve" },
      { resource: "complaint", action: "read_own" },
      { resource: "complaint", action: "read_all" },

      // Feedback Management
      { resource: "feedback", action: "read" },

      { resource: "complaint_categories", action: "create" },
      { resource: "complaint_categories", action: "read" },
      { resource: "complaint_categories", action: "update" },
      { resource: "complaint_categories", action: "delete" },

      // Data Export
      { resource: "data", action: "export" },

    ];

    // Safe to re-run: only permissions that do not exist yet are added
    const existing = await queryInterface.sequelize.query(
      "SELECT resource, action FROM permissions",
      { type: Sequelize.QueryTypes.SELECT },
    );
    const have = new Set(existing.map((p) => `${p.resource}:${p.action}`));
    const missing = permissions.filter((p) => !have.has(`${p.resource}:${p.action}`));
    if (!missing.length) {
      console.log("Permissions already exist");
      return;
    }

    await queryInterface.bulkInsert(
      "permissions",
      missing.map((perm) => ({
        permission_id: uuidv4(),
        resource: perm.resource,
        action: perm.action,
        created_at: now,
        updated_at: now,
      })),
    );
    console.log(`Created ${missing.length} permissions`);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("permissions", null, {});
  },
};
