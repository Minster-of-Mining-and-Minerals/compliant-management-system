"use strict";

/**
 * Removes duplicate permissions and stops them coming back.
 *
 * The permissions seeder relied on a unique constraint that did not exist, so
 * every run inserted another copy of each permission. This keeps one row per
 * (resource, action) — an active one, the oldest — moves every role's grant
 * onto it, drops grants a role now holds twice, deletes the extra copies, and
 * adds unique indexes so neither table can hold duplicates again.
 *
 * Nobody gains or loses access: permission checks compare resource:action
 * names, and every role keeps one grant per name.
 */

const KEEP_ORDER = "ORDER BY is_active DESC, created_at ASC, permission_id ASC";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const run = (sql) => queryInterface.sequelize.query(sql, { transaction });

      // 1. Point every grant at the kept copy of its permission
      await run(`
        WITH ranked AS (
          SELECT permission_id,
                 FIRST_VALUE(permission_id) OVER (PARTITION BY resource, action ${KEEP_ORDER}) AS keeper
          FROM permissions
        )
        UPDATE role_permissions rp
        SET permission_id = ranked.keeper, updated_at = NOW()
        FROM ranked
        WHERE rp.permission_id = ranked.permission_id
          AND ranked.permission_id <> ranked.keeper
      `);

      // 2. A role may now hold the same permission twice: keep one (an active one)
      await run(`
        DELETE FROM role_permissions rp
        USING (
          SELECT role_permission_id,
                 ROW_NUMBER() OVER (
                   PARTITION BY role_id, permission_id
                   ORDER BY is_active DESC, created_at ASC, role_permission_id ASC
                 ) AS rn
          FROM role_permissions
        ) dup
        WHERE rp.role_permission_id = dup.role_permission_id AND dup.rn > 1
      `);

      // 3. Delete the extra copies of each permission (nothing points at them now)
      await run(`
        DELETE FROM permissions p
        USING (
          SELECT permission_id,
                 ROW_NUMBER() OVER (PARTITION BY resource, action ${KEEP_ORDER}) AS rn
          FROM permissions
        ) dup
        WHERE p.permission_id = dup.permission_id AND dup.rn > 1
      `);

      // 4. Never again
      await queryInterface.addIndex("permissions", ["resource", "action"], {
        unique: true,
        name: "permissions_resource_action_unique",
        transaction,
      });
      await queryInterface.addIndex("role_permissions", ["role_id", "permission_id"], {
        unique: true,
        name: "role_permissions_role_permission_unique",
        transaction,
      });
    });
  },

  async down(queryInterface) {
    // The removed duplicates are not restored; only the indexes are dropped.
    await queryInterface.removeIndex("role_permissions", "role_permissions_role_permission_unique");
    await queryInterface.removeIndex("permissions", "permissions_resource_action_unique");
  },
};
