"use strict";

const { MIN_GROUP_SIZE, allQuestions, indexQuestions } = require("./surveyDefinition");

/**
 * Turns a round's responses into results. Pure function: no database access,
 * so it is unit-tested directly (tests/surveyResults.test.js).
 *
 * `responses`: [{ sector_node_id, channel, answers: [{ question_key, item_key,
 *   value_number, value_choice, value_text }] }]
 *
 * Anonymity rules, applied here so hidden numbers never leave the server:
 * - If the whole selection has fewer than MIN_GROUP_SIZE responses, no scores
 *   are returned at all (only the count).
 * - Any group (department, demographic option) smaller than MIN_GROUP_SIZE is
 *   hidden.
 * - If exactly one group in a list would be hidden, the next-smallest group is
 *   hidden too; otherwise the hidden one could be worked out from the total.
 */

const round1 = (n) => Math.round(n * 10) / 10;

const ratingValue = (response, questionKey) => {
  const answer = response.answers.find((a) => a.question_key === questionKey && !a.item_key);
  return answer && Number.isInteger(answer.value_number) ? answer.value_number : null;
};

/** Scores for one set of responses. */
const scoreResponses = (definition, responses) => {
  const scale = definition.scale || { min: 1, max: 5, satisfiedFrom: 4 };
  const levels = [];
  for (let v = scale.min; v <= scale.max; v += 1) levels.push(v);
  const satisfiedFrom = scale.satisfiedFrom ?? scale.max - 1;

  const statements = indexQuestions(definition).map((q) => {
    const values = responses.map((r) => ratingValue(r, q.key)).filter((v) => v !== null);
    const n = values.length;
    const counts = levels.map((level) => values.filter((v) => v === level).length);
    return {
      key: q.key,
      short: q.short || null,
      label: q.label,
      n,
      counts,
      percents: counts.map((c) => (n ? Math.round((c / n) * 100) : 0)),
      average: n ? round1(values.reduce((s, v) => s + v, 0) / n) : null,
      index: n ? Math.round((values.filter((v) => v >= satisfiedFrom).length / n) * 100) : null,
    };
  });

  const scored = statements.filter((s) => s.n > 0);
  let overallIndex = null;
  if (definition.overallKey) {
    overallIndex = statements.find((s) => s.key === definition.overallKey)?.index ?? null;
  } else if (scored.length) {
    overallIndex = Math.round(scored.reduce((s, x) => s + x.index, 0) / scored.length);
  }
  const overallAverage = scored.length
    ? round1(scored.reduce((s, x) => s + x.average, 0) / scored.length)
    : null;

  return { statements, overall: { index: overallIndex, average: overallAverage } };
};

/**
 * Hides small groups, then applies the one-hidden-group rule.
 * `groups`: [{ ...anything, n }] → same items with `hidden` and `hiddenReason`.
 */
const suppressGroups = (groups, minSize = MIN_GROUP_SIZE) => {
  const result = groups.map((g) => ({
    ...g,
    hidden: g.n > 0 && g.n < minSize,
    hiddenReason: g.n > 0 && g.n < minSize ? "small_group" : null,
  }));
  const nonEmpty = result.filter((g) => g.n > 0);
  const hiddenCount = nonEmpty.filter((g) => g.hidden).length;
  if (hiddenCount === 1) {
    const nextSmallest = nonEmpty
      .filter((g) => !g.hidden)
      .sort((a, b) => a.n - b.n)[0];
    if (nextSmallest) {
      nextSmallest.hidden = true;
      nextSmallest.hiddenReason = "protects_another_group";
    }
  }
  return result.map((g) =>
    g.hidden ? { ...g, n: null, index: null, average: null } : g,
  );
};

/**
 * Full results for a round.
 * options: { groupBy: question key of a single_choice question,
 *            minGroupSize, compareWith: responses of an earlier round }
 */
const computeResults = (definition, responses, options = {}) => {
  const minSize = options.minGroupSize ?? MIN_GROUP_SIZE;
  const responseCount = responses.length;

  const channels = {};
  for (const r of responses) channels[r.channel] = (channels[r.channel] || 0) + 1;

  if (responseCount < minSize) {
    return {
      responseCount,
      channels,
      suppressed: true,
      minGroupSize: minSize,
      overall: null,
      statements: [],
      departmentRatings: [],
      byDepartment: [],
      breakdown: null,
    };
  }

  const { statements, overall } = scoreResponses(definition, responses);

  // Change since an earlier round, in index points (only when both are shown)
  if (options.compareWith && options.compareWith.length >= minSize) {
    const previous = scoreResponses(definition, options.compareWith);
    for (const s of statements) {
      const before = previous.statements.find((p) => p.key === s.key);
      s.change = before && before.index !== null && s.index !== null ? s.index - before.index : null;
    }
    overall.change =
      previous.overall.index !== null && overall.index !== null
        ? overall.index - previous.overall.index
        : null;
  }

  // "Rate each department" questions (internal survey)
  const satisfiedFrom = definition.scale?.satisfiedFrom ?? 4;
  const departmentRatings = allQuestions(definition)
    .filter((q) => q.type === "department_rating")
    .map((q) => ({
      questionKey: q.key,
      label: q.label,
      items: suppressGroups(
        (q.items || []).map((item) => {
          const values = responses
            .flatMap((r) => r.answers)
            .filter((a) => a.question_key === q.key && a.item_key === item.key && Number.isInteger(a.value_number))
            .map((a) => a.value_number);
          const n = values.length;
          return {
            key: item.key,
            label: item.label,
            n,
            average: n ? round1(values.reduce((s, v) => s + v, 0) / n) : null,
            index: n ? Math.round((values.filter((v) => v >= satisfiedFrom).length / n) * 100) : null,
          };
        }),
        minSize,
      ),
    }));

  // Department visited (external survey); null = not specified
  const byDeptMap = new Map();
  for (const r of responses) {
    const key = r.sector_node_id || null;
    if (!byDeptMap.has(key)) byDeptMap.set(key, []);
    byDeptMap.get(key).push(r);
  }
  const hasDepartments = [...byDeptMap.keys()].some((k) => k !== null);
  const byDepartment = hasDepartments
    ? suppressGroups(
        [...byDeptMap.entries()].map(([sectorNodeId, group]) => {
          const score = scoreResponses(definition, group);
          return {
            sectorNodeId,
            n: group.length,
            index: score.overall.index,
            average: score.overall.average,
          };
        }),
        minSize,
      )
    : [];

  // Breakdown by a demographic question (gender, age, ...)
  let breakdown = null;
  if (options.groupBy) {
    const q = allQuestions(definition).find(
      (x) => x.key === options.groupBy && x.type === "single_choice",
    );
    if (q) {
      const choiceOf = (r) =>
        r.answers.find((a) => a.question_key === q.key)?.value_choice || null;
      const groups = (q.options || []).map((option) => {
        const group = responses.filter((r) => choiceOf(r) === option.value);
        const score = scoreResponses(definition, group);
        return {
          value: option.value,
          label: option.label,
          n: group.length,
          index: score.overall.index,
          average: score.overall.average,
        };
      });
      const unanswered = responses.filter((r) => choiceOf(r) === null).length;
      if (unanswered > 0) {
        const score = scoreResponses(definition, responses.filter((r) => choiceOf(r) === null));
        groups.push({
          value: null,
          label: { am: "ያልተመለሰ", en: "Not answered" },
          n: unanswered,
          index: score.overall.index,
          average: score.overall.average,
        });
      }
      breakdown = { questionKey: q.key, label: q.label, groups: suppressGroups(groups, minSize) };
    }
  }

  return {
    responseCount,
    channels,
    suppressed: false,
    minGroupSize: minSize,
    overall,
    statements,
    departmentRatings,
    byDepartment,
    breakdown,
    dynamicFieldSummaries: computeDynamicFieldSummaries(definition, responses, minSize),
  };
};

const computeDynamicFieldSummaries = (definition, responses, minSize) => {
  if (responses.length < minSize) return [];
  const summaries = [];
  for (const q of allQuestions(definition)) {
    if (q.includeInAnalytics === false || q.sensitive) continue;
    if (["number", "decimal"].includes(q.type)) {
      const nums = responses
        .flatMap((r) => r.answers)
        .filter((a) => a.question_key === q.key)
        .map((a) => Number(a.value_number ?? a.value_text))
        .filter((n) => Number.isFinite(n));
      if (nums.length) {
        summaries.push({
          key: q.key,
          type: q.type,
          label: q.label,
          n: nums.length,
          min: Math.min(...nums),
          max: Math.max(...nums),
          sum: round1(nums.reduce((s, x) => s + x, 0)),
          average: round1(nums.reduce((s, x) => s + x, 0) / nums.length),
        });
      }
    } else if (["yes_no", "checkbox", "dropdown", "searchable_dropdown", "multiple_choice", "multi_select"].includes(q.type)) {
      const counts = {};
      for (const r of responses) {
        for (const a of r.answers) {
          if (a.question_key !== q.key) continue;
          const raw = a.value_choice ?? a.value_text;
          if (!raw) continue;
          if (raw.startsWith("[")) {
            try {
              const arr = JSON.parse(raw);
              for (const item of arr) counts[item] = (counts[item] || 0) + 1;
            } catch { /* ignore */ }
          } else {
            counts[raw] = (counts[raw] || 0) + 1;
          }
        }
      }
      summaries.push({ key: q.key, type: q.type, label: q.label, counts });
    }
  }
  return summaries;
};

module.exports = { computeResults, scoreResponses, suppressGroups };
