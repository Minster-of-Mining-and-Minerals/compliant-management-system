"use strict";
const { Model } = require("sequelize");

// A QR code printed at one service desk; opens the external survey with that
// department already selected. `code` is random and safe to show publicly.
module.exports = (sequelize, DataTypes) => {
  class SurveyQrCode extends Model {
    static associate(models) {
      SurveyQrCode.belongsTo(models.Survey, { foreignKey: "survey_id", as: "survey" });
      SurveyQrCode.belongsTo(models.SectorNode, { foreignKey: "sector_node_id", as: "department" });
    }
  }

  SurveyQrCode.init(
    {
      qr_code_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      survey_id: { type: DataTypes.UUID, allowNull: false },
      sector_node_id: { type: DataTypes.UUID, allowNull: false },
      code: { type: DataTypes.STRING(32), allowNull: false, unique: true },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
      updated_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      modelName: "SurveyQrCode",
      tableName: "survey_qr_codes",
      timestamps: false,
      underscored: true,
    },
  );

  return SurveyQrCode;
};
