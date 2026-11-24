"use strict";
const { Model } = require("sequelize");

const AUDIENCES = ["internal", "external"];

module.exports = (sequelize, DataTypes) => {
  class Survey extends Model {
    static associate(models) {
      Survey.hasMany(models.SurveyVersion, { foreignKey: "survey_id", as: "versions" });
      Survey.hasMany(models.SurveyRound, { foreignKey: "survey_id", as: "rounds" });
      Survey.hasMany(models.SurveyQrCode, { foreignKey: "survey_id", as: "qrCodes" });
    }
  }

  Survey.init(
    {
      survey_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      code: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      audience: {
        type: DataTypes.STRING(20),
        allowNull: false,
        validate: { isIn: [AUDIENCES] },
      },
      title: { type: DataTypes.STRING(255), allowNull: false },
      title_am: { type: DataTypes.STRING(255), allowNull: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      description_am: { type: DataTypes.TEXT, allowNull: true },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      modelName: "Survey",
      tableName: "surveys",
      timestamps: false,
      underscored: true,
    },
  );

  Survey.AUDIENCES = AUDIENCES;
  return Survey;
};
