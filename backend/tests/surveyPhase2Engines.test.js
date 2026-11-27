"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { evaluateLogic, detectLogicCycles } = require("../services/survey/logicEngine");
const { evaluateFormula, recalculateAnswers } = require("../services/survey/calculationEngine");
const { validateAnswers } = require("../services/survey/answerValidator");

const scale = { min: 1, max: 5, labels: { 1: { en: "1", am: "1" }, 5: { en: "5", am: "5" } } };

describe("Phase 2 — Conditional Logic, Calculations, Repeaters & Cross-Field Validation", () => {
  it("evaluates conditional logic rules and skips hidden fields during validation", () => {
    const def = {
      scale,
      logicRules: [
        {
          id: "r1",
          when: { combinator: "AND", conditions: [{ field: "service_used", operator: "equals", value: "yes" }] },
          then: [{ type: "show_field", target: "rating_q" }, { type: "make_required", target: "rating_q" }],
          else: [{ type: "hide_field", target: "rating_q" }, { type: "show_field", target: "why_not" }],
        },
      ],
      sections: [
        {
          key: "s1",
          title: { en: "S1", am: "" },
          questions: [
            { key: "service_used", type: "yes_no", required: true, label: { en: "Used?", am: "" } },
            { key: "rating_q", type: "rating", required: false, hidden: true, label: { en: "Rate", am: "" } },
            { key: "why_not", type: "short_text", required: true, hidden: true, label: { en: "Why not?", am: "" } },
          ],
        },
      ],
    };

    // Case 1: service_used = no -> rating_q hidden, why_not shown & required
    const noRes = validateAnswers(def, { service_used: "no" });
    assert.ok(noRes.fields.why_not);
    assert.equal(noRes.fields.rating_q, undefined);

    // Case 2: service_used = yes -> rating_q shown & required, why_not hidden
    const yesRes = validateAnswers(def, { service_used: "yes" });
    assert.ok(yesRes.fields.rating_q);
    assert.equal(yesRes.fields.why_not, undefined);
  });

  it("detects circular dependencies in logic rules", () => {
    const { hasCycle, cycle } = detectLogicCycles([
      { id: "1", when: { field: "a", operator: "equals", value: "1" }, then: [{ type: "show_field", target: "b" }] },
      { id: "2", when: { field: "b", operator: "equals", value: "1" }, then: [{ type: "show_field", target: "a" }] },
    ]);
    assert.equal(hasCycle, true);
    assert.ok(cycle.length >= 2);
  });

  it("safely evaluates formulas including repeating group SUM and division by zero", () => {
    assert.equal(evaluateFormula("qty * price", { qty: 3, price: 25 }), 75);
    assert.equal(evaluateFormula("actual / target * 100", { actual: 10, target: 0 }), 0);
    assert.equal(
      evaluateFormula("ROUND(SUM(sites.tonnage), 2)", {
        sites: [{ tonnage: 10.125 }, { tonnage: 5.5 }],
      }),
      15.63,
    );
    assert.equal(evaluateFormula("IF(score >= 4, 100, 0)", { score: 4 }), 100);
  });

  it("recalculates calculated fields and enforces cross-field validation on backend", () => {
    const def = {
      scale,
      crossFieldRules: [
        {
          id: "c1",
          targetField: "allocated",
          operator: "lte",
          sourceField: "total_budget",
          message: { en: "Allocated cannot exceed total budget.", am: "" },
        },
      ],
      sections: [
        {
          key: "s1",
          title: { en: "Budget", am: "" },
          questions: [
            { key: "qty", type: "number", required: true, label: { en: "Qty", am: "" } },
            { key: "unit_price", type: "number", required: true, label: { en: "Unit", am: "" } },
            { key: "total_budget", type: "calculated", label: { en: "Total", am: "" }, calculation: { formula: "qty * unit_price" } },
            { key: "allocated", type: "number", required: true, label: { en: "Allocated", am: "" } },
          ],
        },
      ],
    };

    const bad = validateAnswers(def, { qty: 2, unit_price: 50, total_budget: 9999, allocated: 150 });
    assert.equal(bad.fields.allocated, "Allocated cannot exceed total budget.");

    const ok = validateAnswers(def, { qty: 2, unit_price: 50, allocated: 80 });
    assert.deepEqual(ok.fields, {});
    assert.equal(ok.rows.find((r) => r.question_key === "total_budget").value_text, "100");
  });

  it("validates repeating groups, signature, and GPS coordinates", () => {
    const def = {
      scale,
      sections: [
        {
          key: "s1",
          title: { en: "Inspection", am: "" },
          questions: [
            {
              key: "sites",
              type: "repeater",
              required: true,
              minRecords: 1,
              label: { en: "Sites", am: "" },
              children: [{ key: "company", type: "short_text", required: true, label: { en: "Company", am: "" } }],
            },
            { key: "sig", type: "signature", required: true, label: { en: "Sig", am: "" } },
            { key: "loc", type: "gps", required: true, label: { en: "GPS", am: "" } },
          ],
        },
      ],
    };

    const valid = validateAnswers(def, {
      sites: [{ company: "Ethio Mining" }],
      sig: "data:image/png;base64,AAA",
      loc: { lat: 9.03, lng: 38.74 },
    });
    assert.deepEqual(valid.fields, {});

    const invalid = validateAnswers(def, {
      sites: [{}],
      sig: "not-a-data-url",
      loc: { lat: 200, lng: 38.74 },
    });
    assert.ok(invalid.fields.sites);
    assert.ok(invalid.fields.sig);
    assert.ok(invalid.fields.loc);
  });
});
