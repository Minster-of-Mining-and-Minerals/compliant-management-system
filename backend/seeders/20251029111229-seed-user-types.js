"use strict";
const { v4: uuidv4 } = require("uuid");

// Safe to re-run: only user types that do not exist yet are added.
const USER_TYPES = [
  { name: "external", description: "External user type for development or testing purposes." },
  { name: "internal", description: "Internal user type for development or testing purposes." },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    const now = new Date();
    const existing = await queryInterface.sequelize.query(
      "SELECT name FROM user_types WHERE name IN (:names)",
      { replacements: { names: USER_TYPES.map((t) => t.name) }, type: Sequelize.QueryTypes.SELECT },
    );
    const have = new Set(existing.map((row) => row.name));
    const missing = USER_TYPES.filter((t) => !have.has(t.name));
    if (!missing.length) {
      console.log("User types already exist");
      return;
    }

    await queryInterface.bulkInsert(
      "user_types",
      missing.map((t) => ({ user_type_id: uuidv4(), ...t, created_at: now, updated_at: now })),
    );
    console.log(`Created user types: ${missing.map((t) => t.name).join(", ")}`);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("user_types", null, {});
  },
};
