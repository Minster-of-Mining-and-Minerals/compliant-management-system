"use strict";

/**
 * Conditional Logic Engine (backend).
 * Evaluates AND/OR condition groups deterministically and detects circular dependencies.
 */

const isEmpty = (v) =>
  v === undefined ||
  v === null ||
  (typeof v === "string" && v.trim() === "") ||
  (Array.isArray(v) && v.length === 0);

const evalLeaf = (cond, answers) => {
  const actual = answers?.[cond.field];
  const expected = cond.value;

  switch (cond.operator) {
    case "equals":
      return actual === expected || String(actual ?? "") === String(expected ?? "");
    case "not_equals":
      return actual !== expected && String(actual ?? "") !== String(expected ?? "");
    case "gt":
      return Number(actual) > Number(expected);
    case "gte":
      return Number(actual) >= Number(expected);
    case "lt":
      return Number(actual) < Number(expected);
    case "lte":
      return Number(actual) <= Number(expected);
    case "contains":
      return Array.isArray(actual)
        ? actual.includes(expected)
        : String(actual ?? "").toLowerCase().includes(String(expected ?? "").toLowerCase());
    case "not_contains":
      return Array.isArray(actual)
        ? !actual.includes(expected)
        : !String(actual ?? "").toLowerCase().includes(String(expected ?? "").toLowerCase());
    case "starts_with":
      return String(actual ?? "").toLowerCase().startsWith(String(expected ?? "").toLowerCase());
    case "ends_with":
      return String(actual ?? "").toLowerCase().endsWith(String(expected ?? "").toLowerCase());
    case "is_empty":
      return isEmpty(actual);
    case "is_not_empty":
      return !isEmpty(actual);
    case "between": {
      const n = Number(actual);
      return Array.isArray(expected) && expected.length === 2 && n >= Number(expected[0]) && n <= Number(expected[1]);
    }
    case "is_selected":
      return Array.isArray(actual) ? actual.includes(expected) : actual === expected;
    case "is_not_selected":
      return Array.isArray(actual) ? !actual.includes(expected) : actual !== expected;
    case "matches_any":
      return Array.isArray(expected) && (Array.isArray(actual) ? actual.some((x) => expected.includes(x)) : expected.includes(actual));
    case "matches_all":
      return Array.isArray(expected) && Array.isArray(actual) && expected.every((x) => actual.includes(x));
    default:
      return false;
  }
};

const evalGroup = (group, answers) => {
  if (!group) return true;
  if (group.field && group.operator) return evalLeaf(group, answers);
  const items = group.conditions || [];
  if (items.length === 0) return true;
  if (group.combinator === "OR") return items.some((item) => evalGroup(item, answers));
  return items.every((item) => evalGroup(item, answers));
};

/**
 * Evaluates all `definition.logicRules` against `answers`.
 * Returns:
 *   hiddenFields: Set<string>
 *   hiddenSections: Set<string>
 *   requiredOverrides: Map<string, boolean>
 *   disabledOverrides: Map<string, boolean>
 *   computedAnswers: Record<string, any> (includes set_value actions)
 *   skipToSection: string | null
 *   endForm: boolean
 */
const evaluateLogic = (definition, initialAnswers = {}) => {
  const answers = { ...initialAnswers };
  const hiddenFields = new Set();
  const hiddenSections = new Set();
  const requiredOverrides = new Map();
  const disabledOverrides = new Map();
  let skipToSection = null;
  let endForm = false;

  for (const sec of definition.sections || []) {
    for (const q of sec.questions || []) {
      if (q.hidden) hiddenFields.add(q.key);
    }
  }

  const rules = Array.isArray(definition.logicRules) ? definition.logicRules : [];
  for (const rule of rules) {
    if (rule.enabled === false) continue;
    const matched = evalGroup(rule.when, answers);
    const actions = matched ? rule.then || [] : rule.else || [];

    for (const act of actions) {
      switch (act.type) {
        case "show_field":
          if (act.target) hiddenFields.delete(act.target);
          break;
        case "hide_field":
          if (act.target) hiddenFields.add(act.target);
          break;
        case "show_section":
          if (act.target) hiddenSections.delete(act.target);
          break;
        case "hide_section":
          if (act.target) hiddenSections.add(act.target);
          break;
        case "make_required":
          if (act.target) requiredOverrides.set(act.target, true);
          break;
        case "make_optional":
          if (act.target) requiredOverrides.set(act.target, false);
          break;
        case "enable_field":
          if (act.target) disabledOverrides.set(act.target, false);
          break;
        case "disable_field":
          if (act.target) disabledOverrides.set(act.target, true);
          break;
        case "set_value":
          if (act.target) answers[act.target] = act.value;
          break;
        case "skip_to_section":
          if (act.target) skipToSection = act.target;
          break;
        case "end_form":
          endForm = true;
          break;
      }
    }
  }

  return {
    hiddenFields,
    hiddenSections,
    requiredOverrides,
    disabledOverrides,
    answers,
    skipToSection,
    endForm,
  };
};

const collectConditionFields = (group, out = new Set()) => {
  if (!group) return out;
  if (group.field) out.add(group.field);
  for (const c of group.conditions || []) collectConditionFields(c, out);
  return out;
};

/**
 * Detects circular dependencies across logicRules.
 * Returns { hasCycle: boolean, cycle: string[] }.
 */
const detectLogicCycles = (rules = []) => {
  const adj = new Map();
  for (const rule of rules) {
    const sources = collectConditionFields(rule.when);
    const targets = [...(rule.then || []), ...(rule.else || [])]
      .map((a) => a.target)
      .filter(Boolean);
    for (const src of sources) {
      if (!adj.has(src)) adj.set(src, new Set());
      for (const tgt of targets) adj.get(src).add(tgt);
    }
  }

  const visiting = new Set();
  const visited = new Set();

  const dfs = (node, path) => {
    if (visiting.has(node)) return [...path, node];
    if (visited.has(node)) return null;
    visiting.add(node);
    for (const next of adj.get(node) || []) {
      const cycle = dfs(next, [...path, node]);
      if (cycle) return cycle;
    }
    visiting.delete(node);
    visited.add(node);
    return null;
  };

  for (const node of adj.keys()) {
    const cycle = dfs(node, []);
    if (cycle) return { hasCycle: true, cycle };
  }
  return { hasCycle: false, cycle: [] };
};

module.exports = {
  evalGroup,
  evaluateLogic,
  detectLogicCycles,
};
