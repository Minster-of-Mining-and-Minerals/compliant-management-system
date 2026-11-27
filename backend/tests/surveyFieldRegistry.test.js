"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { validateAnswers } = require("../services/survey/answerValidator");
const { SUPPORTED_FIELD_TYPES } = require("../services/survey/fieldRegistry");

const scale = { min: 1, max: 5, labels: { 1: { en: "1", am: "1" }, 5: { en: "5", am: "5" } } };

describe("survey field registry & dynamic validation", () => {
  it("registers all Phase 1 field types across categories", () => {
    for (const type of [
      "short_text", "long_text", "number", "decimal", "email", "phone", "url",
      "password", "yes_no", "checkbox", "single_choice", "multiple_choice",
      "dropdown", "searchable_dropdown", "multi_select", "date", "time",
      "datetime", "date_range", "rating", "star_rating", "likert", "matrix",
      "ranking", "department_picker", "department_rating",
      "heading", "paragraph", "divider", "info_banner",
    ]) {
      assert.ok(SUPPORTED_FIELD_TYPES.includes(type), `Expected ${type} in SUPPORTED_FIELD_TYPES`);
    }
  });

  it("validates and serializes basic, selection, date, and survey field types", () => {
    const def = {
      scale,
      sections: [
        {
          key: "s1",
          title: { en: "S1", am: "" },
          questions: [
            { key: "h1", type: "heading", label: { en: "Header", am: "" } },
            { key: "full_name", type: "short_text", required: true, label: { en: "Name", am: "" }, validation: { minLength: 2 } },
            { key: "email", type: "email", required: true, label: { en: "Email", am: "" } },
            { key: "age_num", type: "number", required: true, label: { en: "Age", am: "" }, validation: { min: 18, max: 120 } },
            { key: "score_dec", type: "decimal", required: false, label: { en: "Score", am: "" }, validation: { decimals: 2 } },
            { key: "agree", type: "checkbox", required: true, label: { en: "Agree", am: "" } },
            {
              key: "topics",
              type: "multiple_choice",
              required: true,
              label: { en: "Topics", am: "" },
              options: [
                { value: "a", label: { en: "A", am: "" } },
                { value: "b", label: { en: "B", am: "" } },
              ],
            },
            { key: "visit_date", type: "date", required: true, label: { en: "Date", am: "" } },
            { key: "stars", type: "star_rating", required: true, maxStars: 5, label: { en: "Stars", am: "" } },
            {
              key: "mat",
              type: "matrix",
              required: true,
              label: { en: "Matrix", am: "" },
              rows: [{ key: "r1", label: { en: "Row 1", am: "" } }],
              columns: [{ value: "good", label: { en: "Good", am: "" } }],
            },
          ],
        },
      ],
    };

    const { fields, rows } = validateAnswers(def, {
      full_name: "Abebe",
      email: "Abebe@Example.COM",
      age_num: 30,
      score_dec: 4.25,
      agree: true,
      topics: ["a", "b"],
      visit_date: "2026-11-27",
      stars: 4,
      mat: { r1: "good" },
    });

    assert.deepEqual(fields, {});
    assert.equal(rows.find((r) => r.question_key === "email").value_text, "abebe@example.com");
    assert.equal(rows.find((r) => r.question_key === "age_num").value_number, 30);
    assert.equal(rows.find((r) => r.question_key === "stars").value_number, 4);
    assert.equal(rows.find((r) => r.question_key === "mat" && r.item_key === "r1").value_choice, "good");
  });

  it("rejects invalid email, out-of-range number, and inverted date_range", () => {
    const def = {
      scale,
      sections: [
        {
          key: "s1",
          title: { en: "S1", am: "" },
          questions: [
            { key: "email", type: "email", label: { en: "Email", am: "" } },
            { key: "qty", type: "number", label: { en: "Qty", am: "" }, validation: { min: 1, max: 10 } },
            { key: "range", type: "date_range", label: { en: "Range", am: "" } },
          ],
        },
      ],
    };

    const { fields } = validateAnswers(def, {
      email: "not-an-email",
      qty: 20,
      range: { start: "2026-12-10", end: "2026-12-01" },
    });

    assert.ok(fields.email);
    assert.ok(fields.qty);
    assert.ok(fields.range);
  });
});
