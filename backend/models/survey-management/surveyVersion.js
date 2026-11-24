"use strict";
const { Model } = require("sequelize");

// The questions of one survey version, stored as JSON (see seeders for the shape).
// Never edited once a round has used it: changes create a new version.
module.exports = (sequelize, DataTypes) => {
  class SurveyVersion extends Model {
    static associate(models) {
      SurveyVersion.belongsTo(models.Survey, { foreignKey: "survey_id", as: "survey" });
      SurveyVersion.belongsTo(models.User, { foreignKey: "created_by", as: "creator" });
      SurveyVersion.hasMany(models.SurveyRound, { foreignKey: "version_id", as: "rounds" });
    }
  }

  SurveyVersion.init(
    {
      version_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      survey_id: { type: DataTypes.UUID, allowNull: false },
      version_number: { type: DataTypes.INTEGER, allowNull: false },
      definition: { type: DataTypes.JSONB, allowNull: false },
      created_by: { type: DataTypes.UUID, allowNull: true },
      created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      modelName: "SurveyVersion",
      tableName: "survey_versions",
      timestamps: false,
      underscored: true,
    },
  );

  return SurveyVersion;
};
