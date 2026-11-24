"use strict";

const { validate: isUuid } = require("uuid");
const { allQuestions } = require("./surveyDefinition");

const NOT_USED = "not_used";

/**
 * Checks submitted answers against a survey version's questions and turns them
 * into survey_answers rows.
 *
 * `answers` is an object keyed by question key:
 *   { gender: "male", communication: 4, department_visited: "<sector uuid>",
 *     department_service: { ict: 3, human_resources: "not_used" }, strengths: "..." }
 *
 * Returns { fields, rows, departmentId }:
 *   fields       { question_key: message } — empty when everything is valid
 *                (same `fields` shape the rest of the API uses for form errors)
 *   rows         [{ question_key, item_key, value_number, value_choice, value_text }]
 *   departmentId the department_picker answer, if the survey has one
 *
 * `options.presetDepartmentId` (from a QR code) wins over any submitted department.
 */
const validateAnswers = (definition, answers, options = {}) => {
  const fields = {};
  const rows = [];
  let departmentId = null;

  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return { fields: { _form: "Answers must be an object keyed by question." }, rows, departmentId };
  }

  const questions = allQuestions(definition);
  const known = new Set(questions.map((q) => q.key));
  for (const key of Object.keys(answers)) {
    if (!known.has(key)) fields[key] = "Unknown question.";
  }

  const min = definition.scale?.min ?? 1;
  const max = definition.scale?.max ?? 5;
  const isScaleValue = (v) => Number.isInteger(v) && v >= min && v <= max;
  const isEmpty = (v) =>
    v === undefined || v === null || (typeof v === "string" && v.trim() === "");

  for (const q of questions) {
    let value = answers[q.key];

    if (q.type === "department_picker" && options.presetDepartmentId) {
      value = options.presetDepartmentId;
    }

    if (isEmpty(value)) {
      if (q.required) fields[q.key] = "This question is required.";
      continue;
    }

    switch (q.type) {
      case "single_choice": {
        const allowed = (q.options || []).map((o) => o.value);
        if (typeof value !== "string" || !allowed.includes(value)) {
          fields[q.key] = "Choose one of the listed options.";
          break;
        }
        rows.push({ question_key: q.key, value_choice: value });
        break;
      }

      case "rating": {
        if (!isScaleValue(value)) {
          fields[q.key] = `Choose a rating from ${min} to ${max}.`;
          break;
        }
        rows.push({ question_key: q.key, value_number: value });
        break;
      }

      case "department_picker": {
        if (typeof value !== "string" || !isUuid(value)) {
          fields[q.key] = "Choose a department from the list.";
          break;
        }
        departmentId = value;
        break;
      }

      case "department_rating": {
        if (typeof value !== "object" || Array.isArray(value)) {
          fields[q.key] = "Rate each department from the list.";
          break;
        }
        const items = new Map((q.items || []).map((item) => [item.key, item]));
        const itemRows = [];
        let invalid = false;
        for (const [itemKey, itemValue] of Object.entries(value)) {
          if (!items.has(itemKey)) {
            invalid = true;
            continue;
          }
          if (isEmpty(itemValue)) continue;
          if (itemValue === NOT_USED && q.allowNotUsed) {
            itemRows.push({ question_key: q.key, item_key: itemKey, value_choice: NOT_USED });
          } else if (isScaleValue(itemValue)) {
            itemRows.push({ question_key: q.key, item_key: itemKey, value_number: itemValue });
          } else {
            invalid = true;
          }
        }
        if (invalid) {
          fields[q.key] = `Each department needs a rating from ${min} to ${max}${q.allowNotUsed ? ' or "not used"' : ""}.`;
          break;
        }
        if (q.required && itemRows.length === 0) {
          fields[q.key] = "This question is required.";
          break;
        }
        rows.push(...itemRows);
        break;
      }

      case "text": {
        if (typeof value !== "string") {
          fields[q.key] = "Answer must be text.";
          break;
        }
        const textValue = value.trim();
        const maxLength = q.maxLength || 2000;
        if (textValue.length > maxLength) {
          fields[q.key] = `Answer must be at most ${maxLength} characters.`;
          break;
        }
        rows.push({ question_key: q.key, value_text: textValue });
        break;
      }

      default:
        fields[q.key] = "Unsupported question type.";
    }
  }

  return { fields, rows, departmentId };
};

module.exports = { validateAnswers, NOT_USED };
