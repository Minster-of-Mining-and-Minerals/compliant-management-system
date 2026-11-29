"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { sanitizeSpreadsheetCell, buildDynamicCsv, buildDynamicJson } = require("../services/survey/exportService");
const { computeResults } = require("../services/survey/resultsService");
const { isSafeWebhookUrl } = require("../services/survey/workflowService");

describe("Phase 4 — Exports, Dynamic Analytics & Workflow Security", () => {
  it("neutralizes spreadsheet formula injection in CSV cells", () => {
    assert.equal(sanitizeSpreadsheetCell("=CMD('calc')"), "'=CMD('calc')");
    assert.equal(sanitizeSpreadsheetCell("+1+1"), "'+1+1");
    assert.equal(sanitizeSpreadsheetCell("-10"), "'-10");
    assert.equal(sanitizeSpreadsheetCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
    assert.equal(sanitizeSpreadsheetCell("Normal text"), "Normal text");
  });

  it("builds dynamic CSV and JSON exports respecting sensitive and includeInExport flags", () => {
    const def = {
      scale: { min: 1, max: 5, satisfiedFrom: 4 },
      sections: [
        {
          key: "s1",
          title: { en: "S1", am: "" },
          questions: [
            { key: "dept", type: "short_text", label: { en: "Department", am: "" } },
            { key: "secret", type: "short_text", sensitive: true, label: { en: "Secret", am: "" } },
            { key: "skip_export", type: "short_text", includeInExport: false, label: { en: "Internal", am: "" } },
            {
              key: "repeat",
              type: "repeating_group",
              label: { en: "Household", am: "" },
              children: [{ key: "phone", sensitive: true }],
            },
          ],
        },
      ],
    };

    const responses = Array.from({ length: 5 }, (_, i) => ({
      submitted_on: "2026-11-27",
      channel: "web",
      sector_node_id: null,
      answers: [
        { question_key: "dept", value_text: i === 0 ? "=EVIL()" : `Dept ${i}` },
        { question_key: "secret", value_text: "CONFIDENTIAL" },
        { question_key: "skip_export", value_text: "HIDDEN" },
        { question_key: "repeat", value_text: '[{"phone":"PRIVATE-PHONE"}]' },
      ],
    }));

    const csv = buildDynamicCsv({
      survey: { code: "test", title: "Test", audience: "external" },
      definition: def,
      responses,
      departmentNames: new Map(),
    });
    assert.ok(csv.includes("'=EVIL()"));
    assert.ok(!csv.includes("CONFIDENTIAL"));
    assert.ok(!csv.includes("HIDDEN"));
    assert.ok(!csv.includes("PRIVATE-PHONE"));

    const json = buildDynamicJson({
      survey: { code: "test", title: "Test", audience: "external" },
      round: { round_id: "r1", name: "Round 1", status: "open" },
      definition: def,
      responses,
      departmentNames: new Map(),
    });
    assert.equal(json.responseCount, 5);
    assert.equal(json.responses[0].answers.secret, undefined);
    assert.equal(json.responses[0].answers.repeat, undefined);
    assert.equal(buildDynamicCsv({
      survey: { audience: "external" }, definition: def, responses: responses.slice(0, 4), departmentNames: new Map(),
    }).split("\r\n").length, 1);
  });

  it("computes dynamic field summaries for numeric and choice fields", () => {
    const def = {
      scale: { min: 1, max: 5, satisfiedFrom: 4 },
      sections: [
        {
          key: "s1",
          title: { en: "S1", am: "" },
          questions: [
            { key: "amount", type: "number", label: { en: "Amount", am: "" } },
            { key: "used", type: "yes_no", label: { en: "Used?", am: "" } },
          ],
        },
      ],
    };
    const responses = [10, 20, 30, 40, 50].map((val, i) => ({
      channel: "web",
      sector_node_id: null,
      answers: [
        { question_key: "amount", value_number: val },
        { question_key: "used", value_choice: i % 2 === 0 ? "yes" : "no" },
      ],
    }));

    const res = computeResults(def, responses);
    const numSummary = res.dynamicFieldSummaries.find((s) => s.key === "amount");
    const ynSummary = res.dynamicFieldSummaries.find((s) => s.key === "used");
    assert.equal(numSummary.average, 30);
    assert.equal(numSummary.min, 10);
    assert.equal(numSummary.max, 50);
    assert.equal(ynSummary.counts.yes, 3);
    assert.equal(ynSummary.counts.no, 2);
  });

  it("blocks SSRF private/loopback webhook URLs", () => {
    assert.equal(isSafeWebhookUrl("https://hooks.example.com/survey"), true);
    assert.equal(isSafeWebhookUrl("http://127.0.0.1:8080/hook"), false);
    assert.equal(isSafeWebhookUrl("http://localhost:3000/hook"), false);
    assert.equal(isSafeWebhookUrl("http://169.254.169.254/latest/meta-data"), false);
    assert.equal(isSafeWebhookUrl("http://10.0.0.5/internal"), false);
  });
});
