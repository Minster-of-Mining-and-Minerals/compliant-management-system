"use strict";
const { Model } = require("sequelize");

/**
 * "This staff member has answered this round" — used only to stop a second
 * submission. It has NO link to survey_responses and no timestamp; never add one.
 */
module.exports = (sequelize, DataTypes) => {
  class SurveyParticipation extends Model {
    static associate(models) {
      SurveyParticipation.belongsTo(models.SurveyRound, { foreignKey: "round_id", as: "round" });
    }
  }

  SurveyParticipation.init(
    {
      participation_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      round_id: { type: DataTypes.UUID, allowNull: false },
      user_id: { type: DataTypes.UUID, allowNull: false },
    },
    {
      sequelize,
      modelName: "SurveyParticipation",
      tableName: "survey_participation",
      timestamps: false,
      underscored: true,
    },
  );

  return SurveyParticipation;
};
