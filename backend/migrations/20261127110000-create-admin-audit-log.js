"use strict";

const grants = [
  ["users", "reset_password", "8185befb-db78-4f0d-8223-e1b3500ad8cf", "018222cd-b174-4dcc-ade3-999d391030b2"],
  ["audit_log", "read", "387fe346-4b1a-4de1-b39a-3a5fb8921bac", "aee3aa5e-fa02-47bd-9936-0687d53525c7"],
];

module.exports = {
  async up(queryInterface, Sequelize) {
    const { sequelize } = queryInterface;
    await sequelize.transaction(async (transaction) => {
      const options = { transaction };
      await queryInterface.addColumn("users", "session_version", {
        type: Sequelize.INTEGER, allowNull: false, defaultValue: 0,
      }, options);
      await queryInterface.createTable("admin_audit_events", {
        event_id: { type: Sequelize.UUID, allowNull: false, primaryKey: true },
        actor_id: { type: Sequelize.UUID, allowNull: false },
        actor_name: { type: Sequelize.STRING, allowNull: false },
        action: { type: Sequelize.STRING(48), allowNull: false },
        target_type: { type: Sequelize.STRING(24), allowNull: false },
        target_id: { type: Sequelize.UUID, allowNull: false },
        target_name: { type: Sequelize.STRING, allowNull: false },
        details: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
      }, options);
      await queryInterface.addIndex("admin_audit_events", ["created_at", "event_id"], options);
      await queryInterface.addIndex("admin_audit_events", ["action", "created_at"], options);

      for (const [resource, action, id, grantId] of grants) {
        const [existing] = await sequelize.query(
          "SELECT permission_id FROM permissions WHERE resource = :resource AND action = :action",
          { ...options, replacements: { resource, action }, type: Sequelize.QueryTypes.SELECT },
        );
        if (!existing) {
          await queryInterface.bulkInsert("permissions", [{ permission_id: id, resource, action }], options);
        }
        await sequelize.query(
          `INSERT INTO role_permissions (role_permission_id, role_id, permission_id)
           SELECT :grantId, roles.role_id, :permissionId FROM roles
           WHERE name = 'admin' AND NOT EXISTS (
             SELECT 1 FROM role_permissions
             WHERE role_id = roles.role_id AND permission_id = :permissionId
           )`,
          { ...options, replacements: { grantId, permissionId: existing?.permission_id || id } },
        );
      }
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const options = { transaction };
      await queryInterface.bulkDelete("role_permissions", {
        role_permission_id: { [Sequelize.Op.in]: grants.map(([, , , id]) => id) },
      }, options);
      await queryInterface.bulkDelete("permissions", {
        permission_id: { [Sequelize.Op.in]: grants.map(([, , id]) => id) },
      }, options);
      await queryInterface.dropTable("admin_audit_events", options);
      await queryInterface.removeColumn("users", "session_version", options);
    });
  },
};
