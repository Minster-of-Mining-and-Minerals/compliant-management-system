"use strict";
const { Model } = require("sequelize");

const STATUSES = ["draft", "open", "closed"];

module.exports = (sequelize, DataTypes) => {
  class SurveyRound extends Model {
    static associate(models) {
      SurveyRound.belongsTo(models.Survey, { foreignKey: "survey_id", as: "survey" });
      SurveyRound.belongsTo(models.SurveyVersion, { foreignKey: "version_id", as: "version" });
      SurveyRound.belongsTo(models.User, { foreignKey: "created_by", as: "creator" });
      SurveyRound.hasMany(models.SurveyResponse, { foreignKey: "round_id", as: "responses" });
    }
  }

  SurveyRound.init(
    {
      round_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      survey_id: { type: DataTypes.UUID, allowNull: false },
      version_id: { type: DataTypes.UUID, allowNull: false },
      name: { type: DataTypes.STRING(100), allowNull: false },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "draft",
        validate: { isIn: [STATUSES] },
      },
      opens_at: { type: DataTypes.DATE, allowNull: true },
      closes_at: { type: DataTypes.DATE, allowNull: true },
      created_by: { type: DataTypes.UUID, allowNull: true },
      created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      modelName: "SurveyRound",
      tableName: "survey_rounds",
      timestamps: false,
      underscored: true,
    },
  );

  SurveyRound.STATUSES = STATUSES;
  return SurveyRound;
};
