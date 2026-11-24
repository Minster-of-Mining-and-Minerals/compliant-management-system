"use strict";

/**
 * Satisfaction surveys (internal staff + external public).
 *
 * Anonymity is part of the schema:
 * - survey_responses / survey_answers hold NO user reference, and the response
 *   keeps only the submission DATE (no time), so answers cannot be matched to
 *   logins or to the participation list by timestamp.
 * - survey_participation only records "this user answered this round", to stop
 *   double submissions. It has no link to any response.
 *
 * Status/type columns are strings validated in the models (no Postgres ENUMs,
 * so adding a value later needs no migration).
 */

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const timestamps = {
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
    };
    const uuidPk = {
      type: Sequelize.UUID,
      defaultValue: Sequelize.UUIDV4,
      primaryKey: true,
      allowNull: false,
    };
    const fk = (table, key, { allowNull = false, onDelete = "CASCADE" } = {}) => ({
      type: Sequelize.UUID,
      allowNull,
      references: { model: table, key },
      onUpdate: "CASCADE",
      onDelete,
    });

    const transaction = await queryInterface.sequelize.transaction();
    try {
      // A survey: "internal_satisfaction" or "external_satisfaction" (and later ones)
      await queryInterface.createTable(
        "surveys",
        {
          survey_id: uuidPk,
          code: { type: Sequelize.STRING(60), allowNull: false, unique: true },
          audience: { type: Sequelize.STRING(20), allowNull: false }, // internal | external
          title: { type: Sequelize.STRING(255), allowNull: false },
          title_am: { type: Sequelize.STRING(255), allowNull: true },
          description: { type: Sequelize.TEXT, allowNull: true },
          description_am: { type: Sequelize.TEXT, allowNull: true },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps,
        },
        { transaction },
      );

      // The questions, as JSON. Editing a published survey creates a new version,
      // so earlier rounds keep the exact questions they were answered with.
      await queryInterface.createTable(
        "survey_versions",
        {
          version_id: uuidPk,
          survey_id: fk("surveys", "survey_id"),
          version_number: { type: Sequelize.INTEGER, allowNull: false },
          definition: { type: Sequelize.JSONB, allowNull: false },
          created_by: fk("users", "user_id", { allowNull: true, onDelete: "SET NULL" }),
          ...timestamps,
        },
        { transaction },
      );
      await queryInterface.addIndex("survey_versions", ["survey_id", "version_number"], {
        unique: true,
        name: "survey_versions_survey_version_unique",
        transaction,
      });

      // A data-collection period, e.g. "2027 Q1"
      await queryInterface.createTable(
        "survey_rounds",
        {
          round_id: uuidPk,
          survey_id: fk("surveys", "survey_id"),
          version_id: fk("survey_versions", "version_id", { onDelete: "RESTRICT" }),
          name: { type: Sequelize.STRING(100), allowNull: false },
          status: { type: Sequelize.STRING(20), allowNull: false, defaultValue: "draft" }, // draft | open | closed
          opens_at: { type: Sequelize.DATE, allowNull: true },
          closes_at: { type: Sequelize.DATE, allowNull: true },
          created_by: fk("users", "user_id", { allowNull: true, onDelete: "SET NULL" }),
          ...timestamps,
        },
        { transaction },
      );
      await queryInterface.addIndex("survey_rounds", ["survey_id", "status"], {
        name: "survey_rounds_survey_status",
        transaction,
      });

      // One QR code per service desk / department (external survey)
      await queryInterface.createTable(
        "survey_qr_codes",
        {
          qr_code_id: uuidPk,
          survey_id: fk("surveys", "survey_id"),
          sector_node_id: fk("sector_nodes", "sector_node_id"),
          code: { type: Sequelize.STRING(32), allowNull: false, unique: true },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps,
        },
        { transaction },
      );

      // One submitted questionnaire. NO user reference, date only.
      await queryInterface.createTable(
        "survey_responses",
        {
          response_id: uuidPk,
          round_id: fk("survey_rounds", "round_id"),
          version_id: fk("survey_versions", "version_id", { onDelete: "RESTRICT" }),
          submitted_on: { type: Sequelize.DATEONLY, allowNull: false },
          channel: { type: Sequelize.STRING(30), allowNull: false }, // web | qr | staff | paper | complaint_followup
          // Department the citizen visited (from the QR code or the picker)
          sector_node_id: fk("sector_nodes", "sector_node_id", { allowNull: true, onDelete: "SET NULL" }),
        },
        { transaction },
      );
      await queryInterface.addIndex("survey_responses", ["round_id"], {
        name: "survey_responses_round",
        transaction,
      });

      // One answer to one question
      await queryInterface.createTable(
        "survey_answers",
        {
          answer_id: uuidPk,
          response_id: fk("survey_responses", "response_id"),
          question_key: { type: Sequelize.STRING(60), allowNull: false },
          // For "rate each department" questions: which department this rating is for
          item_key: { type: Sequelize.STRING(60), allowNull: true },
          value_number: { type: Sequelize.INTEGER, allowNull: true },
          value_choice: { type: Sequelize.STRING(60), allowNull: true },
          value_text: { type: Sequelize.TEXT, allowNull: true },
        },
        { transaction },
      );
      await queryInterface.addIndex("survey_answers", ["response_id"], {
        name: "survey_answers_response",
        transaction,
      });
      await queryInterface.addIndex("survey_answers", ["question_key"], {
        name: "survey_answers_question",
        transaction,
      });

      // "This staff member has answered this round" — nothing else, no timestamps
      await queryInterface.createTable(
        "survey_participation",
        {
          participation_id: uuidPk,
          round_id: fk("survey_rounds", "round_id"),
          user_id: fk("users", "user_id"),
        },
        { transaction },
      );
      await queryInterface.addIndex("survey_participation", ["round_id", "user_id"], {
        unique: true,
        name: "survey_participation_round_user_unique",
        transaction,
      });

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      for (const table of [
        "survey_participation",
        "survey_answers",
        "survey_responses",
        "survey_qr_codes",
        "survey_rounds",
        "survey_versions",
        "surveys",
      ]) {
        await queryInterface.dropTable(table, { transaction });
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
