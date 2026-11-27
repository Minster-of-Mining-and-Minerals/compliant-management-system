"use strict";

const { allQuestions } = require("./surveyDefinition");
const { FIELD_REGISTRY, NOT_USED, isEmpty } = require("./fieldRegistry");
const { evaluateLogic } = require("./logicEngine");
const { recalculateAnswers } = require("./calculationEngine");

/**
 * Evaluates cross-field validation rules on `answers`.
 */
const validateCrossFieldRules = (definition, answers, hiddenFields, fields) => {
  const rules = Array.isArray(definition.crossFieldRules) ? definition.crossFieldRules : [];
  for (const rule of rules) {
    if (!rule.targetField || !rule.sourceField || !rule.operator) continue;
    if (hiddenFields.has(rule.targetField) || hiddenFields.has(rule.sourceField)) continue;
    const a = answers[rule.targetField];
    const b = answers[rule.sourceField];
    if (isEmpty(a) || isEmpty(b)) continue;

    let ok = true;
    switch (rule.operator) {
      case "gt": ok = Number(a) > Number(b); break;
      case "gte": ok = Number(a) >= Number(b); break;
      case "lt": ok = Number(a) < Number(b); break;
      case "lte": ok = Number(a) <= Number(b); break;
      case "eq": ok = String(a) === String(b); break;
      case "neq": ok = String(a) !== String(b); break;
      case "after_date": ok = String(a) > String(b); break;
      case "before_date": ok = String(a) < String(b); break;
    }
    if (!ok && !fields[rule.targetField]) {
      fields[rule.targetField] = rule.message?.en || "Value does not satisfy cross-field rule.";
    }
  }
};

/**
 * Checks submitted answers against a survey version's questions using the
 * Field Registry, Conditional Logic Engine, Calculation Engine, and Cross-Field Rules.
 */
const validateAnswers = (definition, rawAnswers, options = {}) => {
  const fields = {};
  const rows = [];
  let departmentId = null;

  if (!rawAnswers || typeof rawAnswers !== "object" || Array.isArray(rawAnswers)) {
    return { fields: { _form: "Answers must be an object keyed by question." }, rows, departmentId };
  }

  // 1. Recompute calculated fields server-side, then evaluate conditional logic
  const calculated = recalculateAnswers(definition, rawAnswers);
  const logic = evaluateLogic(definition, calculated);
  const answers = logic.answers;

  const questions = allQuestions(definition);
  const known = new Set(
    questions
      .filter((q) => !FIELD_REGISTRY[q.type]?.isDisplayOnly)
      .map((q) => q.key),
  );
  for (const key of Object.keys(answers)) {
    if (!known.has(key)) fields[key] = "Unknown question.";
  }

  for (const sec of definition.sections || []) {
    const secHidden = logic.hiddenSections.has(sec.key);
    for (const q of sec.questions || []) {
      const handler = FIELD_REGISTRY[q.type];
      if (!handler) {
        fields[q.key] = "Unsupported question type.";
        continue;
      }
      if (handler.isDisplayOnly) continue;

      const isHidden = secHidden || logic.hiddenFields.has(q.key);
      if (isHidden) continue;

      let value = answers[q.key];

      if (q.type === "department_picker" && options.presetDepartmentId) {
        value = options.presetDepartmentId;
      }

      const isRequired = logic.requiredOverrides.has(q.key)
        ? logic.requiredOverrides.get(q.key)
        : Boolean(q.required);

      if (isEmpty(value)) {
        if (isRequired) {
          fields[q.key] = q.validationMessages?.required?.en || "This question is required.";
        }
        continue;
      }

      const err = handler.validate(q, value, definition);
      if (err) {
        fields[q.key] = err;
        continue;
      }

      if (q.type === "department_picker") {
        departmentId = value;
      } else if (handler.serialize) {
        rows.push(...handler.serialize(q, value));
      }
    }
  }

  validateCrossFieldRules(definition, answers, logic.hiddenFields, fields);

  return { fields, rows, departmentId };
};

module.exports = { validateAnswers, NOT_USED };
