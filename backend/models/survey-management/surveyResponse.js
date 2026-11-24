"use strict";
const { Model } = require("sequelize");

const CHANNELS = ["web", "qr", "staff", "paper", "complaint_followup"];

/**
 * One submitted questionnaire.
 * ANONYMOUS BY DESIGN: there is deliberately no user column and only the
 * submission DATE is kept. Do not add a user reference or a timestamp here.
 */
module.exports = (sequelize, DataTypes) => {
  class SurveyResponse extends Model {
    static associate(models) {
      SurveyResponse.belongsTo(models.SurveyRound, { foreignKey: "round_id", as: "round" });
      SurveyResponse.belongsTo(models.SurveyVersion, { foreignKey: "version_id", as: "version" });
      SurveyResponse.belongsTo(models.SectorNode, { foreignKey: "sector_node_id", as: "department" });
      SurveyResponse.hasMany(models.SurveyAnswer, { foreignKey: "response_id", as: "answers" });
    }
  }

  SurveyResponse.init(
    {
      response_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      round_id: { type: DataTypes.UUID, allowNull: false },
      version_id: { type: DataTypes.UUID, allowNull: false },
      submitted_on: { type: DataTypes.DATEONLY, allowNull: false },
      channel: {
        type: DataTypes.STRING(30),
        allowNull: false,
        validate: { isIn: [CHANNELS] },
      },
      sector_node_id: { type: DataTypes.UUID, allowNull: true },
    },
    {
      sequelize,
      modelName: "SurveyResponse",
      tableName: "survey_responses",
      timestamps: false,
      underscored: true,
    },
  );

  SurveyResponse.CHANNELS = CHANNELS;
  return SurveyResponse;
};
