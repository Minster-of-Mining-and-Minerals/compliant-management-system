"use strict";
const { Model } = require("sequelize");

// One answer to one question. Exactly one value column is used, depending on
// the question type (rating -> value_number, choice -> value_choice, text -> value_text).
module.exports = (sequelize, DataTypes) => {
  class SurveyAnswer extends Model {
    static associate(models) {
      SurveyAnswer.belongsTo(models.SurveyResponse, { foreignKey: "response_id", as: "response" });
    }
  }

  SurveyAnswer.init(
    {
      answer_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      response_id: { type: DataTypes.UUID, allowNull: false },
      question_key: { type: DataTypes.STRING(60), allowNull: false },
      item_key: { type: DataTypes.STRING(60), allowNull: true },
      value_number: { type: DataTypes.INTEGER, allowNull: true },
      value_choice: { type: DataTypes.STRING(60), allowNull: true },
      value_text: { type: DataTypes.TEXT, allowNull: true },
    },
    {
      sequelize,
      modelName: "SurveyAnswer",
      tableName: "survey_answers",
      timestamps: false,
      underscored: true,
    },
  );

  return SurveyAnswer;
};
