"use strict";
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcrypt");

// The first administrator comes from ADMIN_EMAIL / ADMIN_PASSWORD. In production
// both are required and the password must be strong; the admin is also asked to
// change it at first sign-in. Development keeps the old local defaults.
const isProduction = process.env.NODE_ENV === "production";
const getAdminCredentials = () => {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";

  if (isProduction) {
    if (!email || password.length < 12 || password.includes("CHANGE_ME")) {
      throw new Error(
        "Set ADMIN_EMAIL and a strong ADMIN_PASSWORD (12+ characters) before seeding in production.",
      );
    }
    return { email, password };
  }
  return { email: email || "admin@gmail.com", password: password || "password" };
};

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    const now = new Date();

    try {
      // Step 1: Find or create Admin Role
      console.log("Creating Admin Role...");
      const adminRoleId = uuidv4();

      const existingRole = await queryInterface.rawSelect(
        "roles",
        {
          where: { name: "admin" },
          transaction,
        },
        ["role_id"],
      );

      let roleId;
      if (existingRole) {
        roleId = existingRole;
        console.log("Admin role already exists");
      } else {
        roleId = adminRoleId;
        await queryInterface.bulkInsert(
          "roles",
          [
            {
              role_id: roleId,
              name: "admin",
              description: "System Administrator with full permissions",
              is_active: true,
              created_at: now,
              updated_at: now,
            },
          ],
          { transaction },
        );
        console.log("Admin role created");
      }

      // Step 2: Get all permissions from the database
      console.log("Fetching all permissions...");
      const permissions = await queryInterface.sequelize.query(
        "SELECT permission_id FROM permissions WHERE is_active = true",
        { type: Sequelize.QueryTypes.SELECT, transaction },
      );

      console.log(`Found ${permissions.length} permissions`);

      // Step 3: Assign all permissions to admin role (only the ones it lacks;
      // role_permissions has no unique index, so re-running must not insert twice)
      console.log("Assigning permissions to admin role...");
      const held = await queryInterface.sequelize.query(
        "SELECT permission_id FROM role_permissions WHERE role_id = :roleId",
        { replacements: { roleId }, type: Sequelize.QueryTypes.SELECT, transaction },
      );
      const heldIds = new Set(held.map((row) => row.permission_id));
      const rolePermissions = permissions.filter((p) => !heldIds.has(p.permission_id)).map((permission) => ({
        role_permission_id: uuidv4(),
        role_id: roleId,
        permission_id: permission.permission_id,
        is_active: true,
        created_at: now,
        updated_at: now,
      }));

      if (rolePermissions.length > 0) {
        await queryInterface.bulkInsert("role_permissions", rolePermissions, {
          transaction,
          ignoreDuplicates: true,
        });
        console.log(
          `Assigned ${rolePermissions.length} permissions to admin role`,
        );
      }

      // An administrator already exists (e.g. a live server): nothing more to do,
      // and ADMIN_EMAIL / ADMIN_PASSWORD are not needed.
      const [existingAdmin] = await queryInterface.sequelize.query(
        `SELECT u.email FROM user_roles ur JOIN users u ON u.user_id = ur.user_id
         WHERE ur.role_id = :roleId AND ur.is_active = true LIMIT 1`,
        { replacements: { roleId }, type: Sequelize.QueryTypes.SELECT, transaction },
      );
      if (existingAdmin) {
        console.log("An administrator already exists; skipping admin user creation");
        await transaction.commit();
        return;
      }

      // Step 4: Create Admin User
      console.log("Creating admin user...");

      // First, try to get the user_type_id
      let userTypeId;
      const userTypes = await queryInterface.sequelize.query(
        `SELECT user_type_id FROM user_types WHERE name = 'internal' LIMIT 1`,
        {
          type: Sequelize.QueryTypes.SELECT,
          transaction,
          plain: true, // Returns a single object instead of array
        },
      );

      if (userTypes) {
        userTypeId = userTypes.user_type_id;
        console.log(`Found user_type_id: ${userTypeId}`);
      } else {
        // If not found, try to find it without transaction (committed data)
        console.log(
          "User type not found in transaction, trying without transaction...",
        );
        const userTypesWithoutTransaction =
          await queryInterface.sequelize.query(
            `SELECT user_type_id FROM user_types WHERE name = 'internal' LIMIT 1`,
            {
              type: Sequelize.QueryTypes.SELECT,
              plain: true,
            },
          );

        if (userTypesWithoutTransaction) {
          userTypeId = userTypesWithoutTransaction.user_type_id;
          console.log(`Found user_type_id without transaction: ${userTypeId}`);
        } else {
          // Last resort: Create the user_type if it doesn't exist
          console.log("Creating internal type...");
          const newUserTypeId = uuidv4();
          await queryInterface.bulkInsert(
            "user_types",
            [
              {
                user_type_id: newUserTypeId,
                name: "internal",
                description:
                  "Internal staff or employees within the organization",
                created_at: now,
                updated_at: now,
              },
            ],
            { transaction },
          );
          userTypeId = newUserTypeId;
          console.log(`Created new user_type_id: ${userTypeId}`);
        }
      }

      const adminUserId = uuidv4();
      const admin = getAdminCredentials();
      const hashedPassword = await bcrypt.hash(admin.password, 10);

      const existingUser = await queryInterface.rawSelect(
        "users",
        {
          where: { email: admin.email },
          transaction,
        },
        ["user_id"],
      );

      let userId;
      if (existingUser) {
        userId = existingUser;
        console.log("Admin user already exists");
      } else {
        userId = adminUserId;
        await queryInterface.bulkInsert(
          "users",
          [
            {
              user_id: userId,
              full_name: "System Administrator",
              email: admin.email,
              password: hashedPassword,
              user_type_id: userTypeId,
              phone_number: isProduction ? null : "251911000001",
              profile_image: null,
              // Production: force a password change at first sign-in
              is_first_logged_in: isProduction,
              last_login_at: null,
              password_changed_at: null,
              is_active: true,
              created_at: now,
              updated_at: now,
            },
          ],
          { transaction },
        );
        console.log("Admin user created");
      }

      // Step 5: Assign Admin Role to Admin User
      console.log("Assigning admin role to user...");

      // Check if user already has the role
      const existingUserRole = await queryInterface.rawSelect(
        "user_roles",
        {
          where: {
            user_id: userId,
            role_id: roleId,
          },
          transaction,
        },
        ["user_role_id"],
      );

      if (!existingUserRole) {
        // For self-assigned admin role, use the admin user's ID as assigned_by
        await queryInterface.bulkInsert(
          "user_roles",
          [
            {
              user_role_id: uuidv4(),
              user_id: userId,
              role_id: roleId,
              assigned_by: userId, // Admin user assigns to themselves
              assigned_at: now, // Explicitly set assigned_at
              is_active: true,
              created_at: now,
              updated_at: now,
            },
          ],
          { transaction },
        );
        console.log("Admin role assigned to user");
      } else {
        console.log("User already has admin role");
      }

      await transaction.commit();
      console.log("Admin setup completed successfully!");
    } catch (error) {
      await transaction.rollback();
      console.error("Error in admin seed:", error);
      throw error;
    }
  },

  async down(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      // Find admin user
      const adminUser = await queryInterface.sequelize.query(
        "SELECT user_id FROM users WHERE email = :email",
        {
          type: Sequelize.QueryTypes.SELECT,
          transaction,
          replacements: { email: getAdminCredentials().email },
        },
      );

      if (adminUser && adminUser.length > 0) {
        const userId = adminUser[0].user_id;

        // Remove user roles
        await queryInterface.bulkDelete(
          "user_roles",
          { user_id: userId },
          { transaction },
        );

        // Remove admin user
        await queryInterface.bulkDelete(
          "users",
          { user_id: userId },
          { transaction },
        );
      }

      // Find admin role
      const adminRole = await queryInterface.sequelize.query(
        "SELECT role_id FROM roles WHERE name = 'admin'",
        { type: Sequelize.QueryTypes.SELECT, transaction },
      );

      if (adminRole && adminRole.length > 0) {
        const roleId = adminRole[0].role_id;

        // Remove role permissions
        await queryInterface.bulkDelete(
          "role_permissions",
          { role_id: roleId },
          { transaction },
        );

        // Remove admin role
        await queryInterface.bulkDelete(
          "roles",
          { role_id: roleId },
          { transaction },
        );
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
