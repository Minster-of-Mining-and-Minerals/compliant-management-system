"use strict";

const permissions = [
  {
    action: "update",
    id: "f308b4ca-fe44-4dda-ad61-0c549308c037",
    grantId: "cec33299-0ec3-4b9b-bc57-e67ed373ed01",
  },
  {
    action: "delete",
    id: "3164738a-cef9-43c8-994f-dbabfa2538bd",
    grantId: "b20fa58f-fb23-4a7d-8d1f-0d2c81f30055",
  },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    const { sequelize } = queryInterface;
    await sequelize.transaction(async (transaction) => {
      const [admin] = await sequelize.query(
        "SELECT role_id FROM roles WHERE name = 'admin'",
        { transaction, type: Sequelize.QueryTypes.SELECT },
      );
      for (const { action, id, grantId } of permissions) {
        const existing = await sequelize.query(
          "SELECT permission_id FROM permissions WHERE resource = 'feedback' AND action = :action",
          { replacements: { action }, transaction, type: Sequelize.QueryTypes.SELECT },
        );
        const permissionId = existing[0]?.permission_id || id;
        if (!existing.length) {
          await queryInterface.bulkInsert(
            "permissions", [{ permission_id: id, resource: "feedback", action }], { transaction },
          );
        }
        if (admin) {
          await sequelize.query(
            `INSERT INTO role_permissions (role_permission_id, role_id, permission_id)
             SELECT :grantId, :roleId, :permissionId
             WHERE NOT EXISTS (
               SELECT 1 FROM role_permissions
               WHERE role_id = :roleId AND permission_id = :permissionId
             )`,
            { replacements: { grantId, roleId: admin.role_id, permissionId }, transaction },
          );
        }
      }
    });
  },

  async down(queryInterface, Sequelize) {
    const { Op } = Sequelize;
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.bulkDelete("role_permissions", {
        role_permission_id: { [Op.in]: permissions.map(({ grantId }) => grantId) },
      }, { transaction });
      await queryInterface.bulkDelete("permissions", {
        permission_id: { [Op.in]: permissions.map(({ id }) => id) },
      }, { transaction });
    });
  },
};
