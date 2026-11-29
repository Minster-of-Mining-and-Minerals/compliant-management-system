"use strict";
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcrypt");

/**
 * Sample staff accounts, one per standard role, for testing and demos.
 *
 *   npm run seed:demo
 *
 * All accounts share DEMO_PASSWORD (default "Demo@Mines2026"). Never run in
 * production. Accounts that already exist (by email) are left untouched.
 *
 * Sector positions matter as much as roles:
 * - officer and viewer are managing representatives of Central Admin, so they
 *   see complaints across the whole Ministry;
 * - the GIE head is set as head of the GIE sector;
 * - the handler is a plain (non-managing) GIE representative and sees only the
 *   complaints assigned to them;
 * - the auditor has no sector, because the audit log is only open to accounts
 *   without one.
 */
const SECTORS = {
  centralAdmin: "c991de46-1e0c-4027-8152-deadc08abd2d",
  ministry: "2c5ede6b-142b-4db7-847a-77d34a89c0ef",
  gie: "c1934d0d-b316-406f-a599-e6282b08ad4b",
};

const ACCOUNTS = [
  { email: "mom.demo.officer@gmail.com", full_name: "Demo Complaint Officer", role: "Complaint Officer",
    sector: SECTORS.ministry, representativeOf: SECTORS.centralAdmin, canManage: true },
  { email: "mom.demo.head.gie@gmail.com", full_name: "Demo GIE Sector Head", role: "Sector Head",
    sector: SECTORS.gie, headOf: SECTORS.gie },
  { email: "mom.demo.handler.gie@gmail.com", full_name: "Demo GIE Case Handler", role: "Case Handler",
    sector: SECTORS.gie, representativeOf: SECTORS.gie, canManage: false },
  { email: "mom.demo.surveys@gmail.com", full_name: "Demo Survey Manager", role: "Survey Manager",
    sector: SECTORS.ministry },
  { email: "mom.demo.viewer@gmail.com", full_name: "Demo Management Viewer", role: "Management Viewer",
    sector: SECTORS.ministry, representativeOf: SECTORS.centralAdmin, canManage: true },
  { email: "mom.demo.auditor@gmail.com", full_name: "Demo Auditor", role: "Auditor", sector: null },
];

module.exports = {
  ACCOUNTS,

  async up(queryInterface, Sequelize) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Demo staff accounts must not be created in production.");
    }

    const transaction = await queryInterface.sequelize.transaction();
    const now = new Date();
    const select = (sql, replacements) =>
      queryInterface.sequelize.query(sql, {
        type: Sequelize.QueryTypes.SELECT,
        replacements,
        transaction,
      });

    try {
      const [internalType] = await select(
        "SELECT user_type_id FROM user_types WHERE name = 'internal' LIMIT 1",
      );
      if (!internalType) throw new Error("User type 'internal' is missing; run npm run seed first.");

      const [adminUser] = await select(
        `SELECT ur.user_id FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id
         WHERE r.name = 'admin' ORDER BY ur.created_at LIMIT 1`,
      );
      if (!adminUser) throw new Error("No admin user found; run npm run seed first.");

      const sectors = await select(
        "SELECT sector_node_id FROM sector_nodes WHERE sector_node_id IN (:ids) AND deleted_at IS NULL",
        { ids: Object.values(SECTORS) },
      );
      if (sectors.length !== Object.values(SECTORS).length) {
        throw new Error("Seeded sectors are missing; run npm run seed first.");
      }

      const passwordHash = await bcrypt.hash(process.env.DEMO_PASSWORD || "Demo@Mines2026", 10);

      for (const account of ACCOUNTS) {
        const [existing] = await select("SELECT user_id FROM users WHERE email = :email", {
          email: account.email,
        });
        if (existing) {
          console.log(`${account.email} already exists, left as is`);
          continue;
        }

        const [role] = await select(
          "SELECT role_id FROM roles WHERE name = :name AND deleted_at IS NULL LIMIT 1",
          { name: account.role },
        );
        if (!role) throw new Error(`Role "${account.role}" is missing; run npm run seed first.`);

        const userId = uuidv4();
        await queryInterface.bulkInsert(
          "users",
          [{
            user_id: userId,
            user_type_id: internalType.user_type_id,
            sector_node_id: account.sector,
            department_id: null,
            full_name: account.full_name,
            email: account.email,
            password: passwordHash,
            phone_number: null,
            is_first_logged_in: false,
            is_active: true,
            session_version: 0,
            created_at: now,
            updated_at: now,
          }],
          { transaction },
        );

        await queryInterface.bulkInsert(
          "user_roles",
          [{
            user_role_id: uuidv4(),
            user_id: userId,
            role_id: role.role_id,
            assigned_by: adminUser.user_id,
            assigned_at: now,
            is_active: true,
            created_at: now,
            updated_at: now,
          }],
          { transaction },
        );

        if (account.headOf) {
          await queryInterface.sequelize.query(
            "UPDATE sector_nodes SET head_id = :userId, updated_at = :now WHERE sector_node_id = :sector AND head_id IS NULL",
            { replacements: { userId, now, sector: account.headOf }, transaction },
          );
        }

        if (account.representativeOf) {
          await queryInterface.bulkInsert(
            "sector_representatives",
            [{
              representative_id: uuidv4(),
              sector_node_id: account.representativeOf,
              user_id: userId,
              appointed_by: adminUser.user_id,
              can_manage: account.canManage,
              valid_from: now,
              valid_until: null,
              notes: "Demo account",
              is_active: true,
              created_at: now,
              updated_at: now,
            }],
            { transaction },
          );
        }

        console.log(`Created ${account.email} (${account.role})`);
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const emails = ACCOUNTS.map((a) => a.email);
    const [users] = await queryInterface.sequelize.query(
      "SELECT user_id FROM users WHERE email IN (:emails)",
      { replacements: { emails } },
    );
    const userIds = users.map((u) => u.user_id);
    if (!userIds.length) return;
    await queryInterface.sequelize.query(
      "UPDATE sector_nodes SET head_id = NULL WHERE head_id IN (:userIds)",
      { replacements: { userIds } },
    );
    await queryInterface.bulkDelete("sector_representatives", { user_id: userIds });
    await queryInterface.bulkDelete("user_roles", { user_id: userIds });
    await queryInterface.bulkDelete("users", { user_id: userIds });
  },
};
