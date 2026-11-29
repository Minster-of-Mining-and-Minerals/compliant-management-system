"use strict";

const ExcelJS = require("exceljs");
const { computeResults } = require("./resultsService");
const { filterIndividualResponses, reportingDefinition } = require("./reportingPrivacy");
const { allQuestions } = require("./surveyDefinition");

/**
 * Builds the Excel workbook for one round's results.
 * Uses computeResults, so the same anonymity rules apply as on screen:
 * nothing is written for hidden groups, and no scores at all under 5 responses.
 */

const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B3A55" } };

const addTable = (sheet, columns, rows) => {
  sheet.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width || 18 }));
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = HEADER_FILL;
  header.alignment = { vertical: "middle", wrapText: true };
  header.height = 30;
  for (const row of rows) sheet.addRow(row);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.eachRow((row, i) => {
    if (i > 1) row.alignment = { vertical: "top", wrapText: true };
  });
};

const hiddenText = (g) =>
  g.hiddenReason === "small_group"
    ? "Hidden: fewer than 5 responses"
    : "Hidden: protects another small group";

/**
 * @param {object} p
 * @param {object} p.survey      Survey model (title, title_am, audience)
 * @param {object} p.round       Round (name, status)
 * @param {object} p.definition  Version definition
 * @param {Array}  p.responses   [{ sector_node_id, channel, answers }] (with value_text)
 * @param {Map}    p.departmentNames  sector_node_id -> { name, name_am }
 * @param {string|null} p.departmentFilterName
 */
const buildResultsWorkbook = async ({ survey, round, definition, responses, departmentNames, departmentFilterName }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Complaint Management System";
  workbook.created = new Date();

  definition = reportingDefinition(definition, true);
  const results = computeResults(definition, responses);

  /* ---------- Summary ---------- */
  const summary = workbook.addWorksheet("Summary");
  addTable(summary, [
    { header: "Item", key: "item", width: 34 },
    { header: "Value", key: "value", width: 60 },
  ], [
    { item: "Survey", value: survey.title },
    { item: "Survey (Amharic)", value: survey.title_am || "" },
    { item: "Round", value: round.name },
    { item: "Round status", value: round.status },
    { item: "Department filter", value: departmentFilterName || "All departments" },
    { item: "Responses", value: results.responseCount },
    ...Object.entries(results.channels).map(([channel, n]) => ({ item: `Responses via ${channel}`, value: n })),
    { item: "Overall satisfaction index (%)", value: results.suppressed ? "Hidden: fewer than 5 responses" : results.overall?.index ?? "" },
    { item: "Average score (1–5)", value: results.suppressed ? "Hidden: fewer than 5 responses" : results.overall?.average ?? "" },
    { item: "Exported", value: new Date().toISOString().slice(0, 10) },
    {
      item: "Anonymity",
      value: "Answers are anonymous. Groups with fewer than 5 responses are hidden, and when only one group would be hidden a second one is hidden too.",
    },
  ]);

  if (!results.suppressed) {
    /* ---------- Statements ---------- */
    const levels = [];
    for (let v = definition.scale.min; v <= definition.scale.max; v += 1) levels.push(v);
    addTable(
      workbook.addWorksheet("Statements"),
      [
        { header: "Statement", key: "short", width: 30 },
        { header: "Statement (Amharic)", key: "shortAm", width: 30 },
        { header: "Full text", key: "label", width: 60 },
        { header: "Answers", key: "n", width: 10 },
        ...levels.map((l) => ({ header: `% ${l} (${definition.scale.labels[l]?.en || l})`, key: `p${l}`, width: 14 })),
        { header: "Average (1–5)", key: "average", width: 12 },
        { header: "Satisfaction index (%)", key: "index", width: 14 },
      ],
      results.statements.map((s) => ({
        short: s.short?.en || s.label.en,
        shortAm: s.short?.am || s.label.am,
        label: s.label.en,
        n: s.n,
        ...Object.fromEntries(levels.map((l, i) => [`p${l}`, s.percents[i]])),
        average: s.average,
        index: s.index,
      })),
    );

    /* ---------- Departments visited (external) ---------- */
    if (results.byDepartment.length) {
      addTable(
        workbook.addWorksheet("Departments"),
        [
          { header: "Department", key: "name", width: 44 },
          { header: "Responses", key: "n", width: 12 },
          { header: "Satisfaction index (%)", key: "index", width: 16 },
          { header: "Average (1–5)", key: "average", width: 12 },
        ],
        results.byDepartment.map((d) => {
          const name = d.sectorNodeId ? departmentNames.get(d.sectorNodeId)?.name || "Unknown department" : "Not specified";
          return d.hidden
            ? { name, n: hiddenText(d), index: "", average: "" }
            : { name, n: d.n, index: d.index, average: d.average };
        }),
      );
    }

    /* ---------- Rate each department (internal) ---------- */
    results.departmentRatings.forEach((dr, i) => {
      addTable(
        workbook.addWorksheet(i === 0 ? "Department ratings" : `Department ratings ${i + 1}`),
        [
          { header: "Department", key: "name", width: 34 },
          { header: "Department (Amharic)", key: "nameAm", width: 34 },
          { header: "Ratings", key: "n", width: 12 },
          { header: "Satisfaction index (%)", key: "index", width: 16 },
          { header: "Average (1–5)", key: "average", width: 12 },
        ],
        dr.items.map((item) =>
          item.hidden
            ? { name: item.label.en, nameAm: item.label.am, n: hiddenText(item), index: "", average: "" }
            : { name: item.label.en, nameAm: item.label.am, n: item.n, index: item.index, average: item.average },
        ),
      );
    });

    /* ---------- Groups (every choice question) ---------- */
    const groupRows = [];
    for (const q of allQuestions(definition).filter((x) => x.type === "single_choice")) {
      const { breakdown } = computeResults(definition, responses, { groupBy: q.key });
      for (const g of breakdown?.groups || []) {
        groupRows.push(
          g.hidden
            ? { question: q.label.en, group: g.label.en, n: hiddenText(g), index: "", average: "" }
            : { question: q.label.en, group: g.label.en, n: g.n, index: g.index, average: g.average },
        );
      }
    }
    if (groupRows.length) {
      addTable(
        workbook.addWorksheet("Groups"),
        [
          { header: "Question", key: "question", width: 22 },
          { header: "Group", key: "group", width: 24 },
          { header: "Responses", key: "n", width: 34 },
          { header: "Satisfaction index (%)", key: "index", width: 16 },
          { header: "Average (1–5)", key: "average", width: 12 },
        ],
        groupRows,
      );
    }

    /* ---------- Written answers ---------- */
    const textQuestions = allQuestions(definition).filter((q) => q.type === "text");
    const isInternal = survey.audience === "internal";
    const answerRows = [];
    for (const question of textQuestions) {
      const answered = responses.filter((response) =>
        response.answers.some((answer) => answer.question_key === question.key && answer.value_text),
      );
      for (const response of filterIndividualResponses(answered)) {
        const answer = response.answers.find(
          (entry) => entry.question_key === question.key && entry.value_text,
        );
        answerRows.push({
          question: question.label.en,
          text: answer.value_text,
          period: isInternal ? String(response.submitted_on).slice(0, 7) : response.submitted_on,
          department: response.sector_node_id ? departmentNames.get(response.sector_node_id)?.name || "" : "",
        });
      }
    }
    // Not in submission order
    answerRows.sort((a, b) => a.question.localeCompare(b.question) || a.text.localeCompare(b.text));
    if (answerRows.length) {
      addTable(
        workbook.addWorksheet("Written answers"),
        [
          { header: "Question", key: "question", width: 40 },
          { header: "Answer", key: "text", width: 80 },
          { header: isInternal ? "Month" : "Date", key: "period", width: 12 },
          ...(isInternal ? [] : [{ header: "Department", key: "department", width: 34 }]),
        ],
        answerRows,
      );
    }
  }

  return workbook;
};

module.exports = { buildResultsWorkbook };
