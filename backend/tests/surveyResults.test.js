"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { computeResults, suppressGroups } = require("../services/survey/resultsService");
const { SURVEYS } = require("../seeders/20261124100100-seed-satisfaction-surveys");

const external = SURVEYS.find((s) => s.code === "external_satisfaction").definition;
const internal = SURVEYS.find((s) => s.code === "internal_satisfaction").definition;

const RATING_KEYS = [
  "information_clarity", "staff_reception", "service_speed", "fairness_integrity",
  "staff_competence", "waiting_area", "complaint_handling", "overall_satisfaction",
];

/** A response where every rating has the same value. */
const response = (rating, { dept = null, gender = "male", channel = "qr" } = {}) => ({
  sector_node_id: dept,
  channel,
  answers: [
    { question_key: "gender", value_choice: gender },
    ...RATING_KEYS.map((key) => ({ question_key: key, value_number: rating })),
  ],
});
const many = (count, rating, opts) => Array.from({ length: count }, () => response(rating, opts));

describe("survey results", () => {
  it("returns no scores when the selection has fewer than minGroupSize responses", () => {
    const result = computeResults(external, many(4, 5), { minGroupSize: 5 });
    assert.equal(result.suppressed, true);
    assert.equal(result.responseCount, 4);
    assert.equal(result.overall, null);
    assert.deepEqual(result.statements, []);
  });

  it("computes distribution, average and satisfaction index", () => {
    // 6 × rating 5, 2 × rating 4, 2 × rating 1 → index 80%, average 4.0
    const result = computeResults(external, [...many(6, 5), ...many(2, 4), ...many(2, 1)]);
    const overall = result.statements.find((s) => s.key === "overall_satisfaction");
    assert.equal(overall.n, 10);
    assert.deepEqual(overall.counts, [2, 0, 0, 2, 6]);
    assert.deepEqual(overall.percents, [20, 0, 0, 20, 60]);
    assert.equal(overall.average, 4);
    assert.equal(overall.index, 80);
    // external survey: headline index comes from the "overall satisfaction" question
    assert.equal(result.overall.index, 80);
    assert.equal(result.channels.qr, 10);
  });

  it("uses the average of statement indexes when there is no overall question", () => {
    const answers = (v) => ({
      sector_node_id: null,
      channel: "staff",
      answers: [
        { question_key: "communication", value_number: v },
        { question_key: "teamwork", value_number: 5 },
      ],
    });
    const result = computeResults(internal, [answers(1), answers(1), answers(1), answers(5), answers(5)]);
    // communication 40%, teamwork 100% → overall 70%
    assert.equal(result.statements.find((s) => s.key === "communication").index, 40);
    assert.equal(result.overall.index, 70);
  });

  it("hides departments with fewer than 5 responses, and one more when only one would be hidden", () => {
    const responses = [
      ...many(20, 5, { dept: "dept-a" }),
      ...many(8, 4, { dept: "dept-b" }),
      ...many(3, 1, { dept: "dept-c" }),
    ];
    const result = computeResults(external, responses, { minGroupSize: 5 });
    const byId = Object.fromEntries(result.byDepartment.map((d) => [d.sectorNodeId, d]));
    assert.equal(byId["dept-c"].hidden, true);
    assert.equal(byId["dept-c"].hiddenReason, "small_group");
    assert.equal(byId["dept-c"].n, null);
    assert.equal(byId["dept-c"].index, null);
    // dept-c alone could be worked out from the total, so the next smallest (dept-b) is hidden too
    assert.equal(byId["dept-b"].hidden, true);
    assert.equal(byId["dept-b"].hiddenReason, "protects_another_group");
    assert.equal(byId["dept-a"].hidden, false);
    assert.equal(byId["dept-a"].index, 100);
  });

  it("does not add extra hiding when two or more groups are already hidden", () => {
    const groups = suppressGroups([{ n: 2 }, { n: 3 }, { n: 10 }, { n: 12 }], 5);
    assert.deepEqual(groups.map((g) => g.hidden), [true, true, false, false]);
  });

  it("breaks results down by a demographic question with the same rules", () => {
    const responses = [
      ...many(10, 5, { gender: "male" }),
      ...many(9, 2, { gender: "female" }),
      ...many(2, 3, { gender: "prefer_not" }),
    ];
    const { breakdown } = computeResults(external, responses, { groupBy: "gender", minGroupSize: 5 });
    const byValue = Object.fromEntries(breakdown.groups.map((g) => [g.value, g]));
    assert.equal(byValue.prefer_not.hidden, true);
    assert.equal(byValue.female.hidden, true); // protects prefer_not
    assert.equal(byValue.male.hidden, false);
    assert.equal(byValue.male.index, 100);
  });

  it("ignores a group-by key that is not a choice question", () => {
    const { breakdown } = computeResults(external, many(6, 4), { groupBy: "overall_satisfaction" });
    assert.equal(breakdown, null);
  });

  it("reports change against an earlier round", () => {
    const result = computeResults(external, many(10, 5), { compareWith: [...many(5, 5), ...many(5, 2)] });
    assert.equal(result.overall.change, 50);
    assert.equal(result.statements.find((s) => s.key === "service_speed").change, 50);
  });
});
