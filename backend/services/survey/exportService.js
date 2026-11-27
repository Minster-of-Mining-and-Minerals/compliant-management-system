"use strict";

const { allQuestions } = require("./surveyDefinition");
const { computeResults } = require("./resultsService");

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel cells starting with =, +, -, @, tab, CR).
 */
const sanitizeSpreadsheetCell = (val) => {
  if (val === null || val === undefined) return "";
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
};

const escapeCsv = (val) => {
  const safe = sanitizeSpreadsheetCell(val);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

const extractAnswerValue = (response, q) => {
  const matches = (response.answers || []).filter((a) => a.question_key === q.key);
  if (!matches.length) return "";
  if (q.type === "department_rating" || q.type === "matrix") {
    const obj = {};
    for (const m of matches) {
      obj[m.item_key] = m.value_number ?? m.value_choice ?? m.value_text ?? "";
    }
    return JSON.stringify(obj);
  }
  const first = matches[0];
  return first.value_number ?? first.value_choice ?? first.value_text ?? "";
};

const buildDynamicCsv = ({ survey, definition, responses, departmentNames }) => {
  const isInternal = survey.audience === "internal";
  const exportFields = allQuestions(definition).filter(
    (q) => q.includeInExport !== false && !q.sensitive && !["heading", "paragraph", "divider", "info_banner"].includes(q.type),
  );

  const headers = [
    isInternal ? "Month" : "Date",
    "Channel",
    "Department",
    ...exportFields.map((q) => q.label?.en || q.key),
  ];

  const lines = [headers.map(escapeCsv).join(",")];
  for (const r of responses) {
    const row = [
      isInternal ? String(r.submitted_on).slice(0, 7) : r.submitted_on,
      r.channel,
      r.sector_node_id ? departmentNames.get(r.sector_node_id)?.name || "" : "",
      ...exportFields.map((q) => extractAnswerValue(r, q)),
    ];
    lines.push(row.map(escapeCsv).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
};

const buildDynamicJson = ({ survey, round, definition, responses, departmentNames }) => {
  const results = computeResults(definition, responses);
  const isInternal = survey.audience === "internal";
  const exportFields = allQuestions(definition).filter(
    (q) => q.includeInExport !== false && !q.sensitive && !["heading", "paragraph", "divider", "info_banner"].includes(q.type),
  );

  return {
    survey: { code: survey.code, title: survey.title, audience: survey.audience },
    round: { round_id: round.round_id, name: round.name, status: round.status },
    exportedAt: new Date().toISOString(),
    responseCount: responses.length,
    suppressed: results.suppressed,
    summary: results.suppressed ? null : results,
    responses: results.suppressed
      ? []
      : responses.map((r) => ({
          period: isInternal ? String(r.submitted_on).slice(0, 7) : r.submitted_on,
          channel: r.channel,
          department: r.sector_node_id ? departmentNames.get(r.sector_node_id)?.name || null : null,
          answers: Object.fromEntries(exportFields.map((q) => [q.key, extractAnswerValue(r, q)])),
        })),
  };
};

module.exports = {
  sanitizeSpreadsheetCell,
  buildDynamicCsv,
  buildDynamicJson,
};
