"use strict";

const permissionId = "097c01b2-2760-44a0-bc34-a63dcf8c6868";
const grantId = "a9769529-c775-4428-a80c-c11620751294";
const table = "admin_audit_events";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const options = { transaction };
      await queryInterface.addColumn(table, "status", {
        type: Sequelize.STRING(12), allowNull: false, defaultValue: "success",
      }, options);
      await queryInterface.addColumn(table, "actor_roles", { type: Sequelize.JSONB }, options);
      await queryInterface.addColumn(table, "actor_department_id", { type: Sequelize.UUID }, options);
      await queryInterface.addColumn(table, "actor_department_name", { type: Sequelize.STRING }, options);
      await queryInterface.addColumn(table, "source", { type: Sequelize.STRING(24) }, options);
      await queryInterface.addColumn(table, "request_id", { type: Sequelize.UUID }, options);
      await queryInterface.addIndex(table, ["target_type", "target_id", "created_at"], options);
      await queryInterface.addIndex(table, ["actor_id", "created_at"], options);
      await queryInterface.addIndex(table, ["request_id"], options);

      const [existing] = await queryInterface.sequelize.query(
        "SELECT permission_id FROM permissions WHERE resource = 'audit_log' AND action = 'export'",
        { ...options, type: Sequelize.QueryTypes.SELECT },
      );
      if (!existing) {
        await queryInterface.bulkInsert("permissions", [{ permission_id: permissionId, resource: "audit_log", action: "export" }], options);
      }
      await queryInterface.sequelize.query(
        `INSERT INTO role_permissions (role_permission_id, role_id, permission_id)
         SELECT :grantId, roles.role_id, :permissionId FROM roles
         WHERE roles.name = 'admin' AND NOT EXISTS (
           SELECT 1 FROM role_permissions WHERE role_id = roles.role_id AND permission_id = :permissionId
         )`,
        { ...options, replacements: { grantId, permissionId: existing?.permission_id ?? permissionId } },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const options = { transaction };
      await queryInterface.bulkDelete("role_permissions", { role_permission_id: grantId }, options);
      await queryInterface.bulkDelete("permissions", { permission_id: permissionId }, options);
      await queryInterface.removeIndex(table, ["request_id"], options);
      await queryInterface.removeIndex(table, ["actor_id", "created_at"], options);
      await queryInterface.removeIndex(table, ["target_type", "target_id", "created_at"], options);
      for (const field of ["request_id", "source", "actor_department_name", "actor_department_id", "actor_roles", "status"]) {
        await queryInterface.removeColumn(table, field, options);
      }
    });
  },
};
