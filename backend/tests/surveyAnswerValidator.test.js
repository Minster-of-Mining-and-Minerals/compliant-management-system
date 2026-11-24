"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { validateAnswers } = require("../services/survey/answerValidator");
const { SURVEYS } = require("../seeders/20261124100100-seed-satisfaction-surveys");

const internal = SURVEYS.find((s) => s.code === "internal_satisfaction").definition;
const external = SURVEYS.find((s) => s.code === "external_satisfaction").definition;
const DEPT = "3f1c2b8e-7a4d-4c1e-9b2a-1d5e6f7a8b9c";

const validExternal = () => ({
  department_visited: DEPT,
  gender: "female",
  education: "degree",
  age: "prefer_not",
  information_clarity: 4,
  staff_reception: 5,
  service_speed: 2,
  fairness_integrity: 4,
  staff_competence: 4,
  waiting_area: 3,
  complaint_handling: 3,
  overall_satisfaction: 4,
  strengths: "  ሠራተኞቹ በትህትና አስተናግደውኛል።  ",
});

describe("survey answer validator", () => {
  it("accepts a complete external questionnaire and builds answer rows", () => {
    const { fields, rows, departmentId } = validateAnswers(external, validExternal());
    assert.deepEqual(fields, {});
    assert.equal(departmentId, DEPT);
    assert.equal(rows.filter((r) => r.value_number).length, 8);
    assert.deepEqual(rows.find((r) => r.question_key === "gender"), { question_key: "gender", value_choice: "female" });
    assert.equal(rows.find((r) => r.question_key === "strengths").value_text, "ሠራተኞቹ በትህትና አስተናግደውኛል።");
    // optional open questions that were left empty produce no rows
    assert.equal(rows.some((r) => r.question_key === "problems"), false);
  });

  it("reports every missing required answer at once", () => {
    const { fields } = validateAnswers(external, {});
    assert.equal(fields.department_visited, "This question is required.");
    assert.equal(fields.gender, "This question is required.");
    assert.equal(fields.overall_satisfaction, "This question is required.");
    assert.equal(fields.strengths, undefined); // optional
  });

  it("rejects out-of-range ratings, unknown options and unknown questions", () => {
    const answers = { ...validExternal(), service_speed: 6, waiting_area: 2.5, gender: "other", hacked: 1 };
    const { fields } = validateAnswers(external, answers);
    assert.match(fields.service_speed, /1 to 5/);
    assert.match(fields.waiting_area, /1 to 5/);
    assert.match(fields.gender, /listed options/);
    assert.equal(fields.hacked, "Unknown question.");
  });

  it("uses the QR code's department over a submitted one", () => {
    const preset = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    const { departmentId, fields } = validateAnswers(external, validExternal(), { presetDepartmentId: preset });
    assert.deepEqual(fields, {});
    assert.equal(departmentId, preset);
  });

  it("rejects a department that is not an id", () => {
    const { fields } = validateAnswers(external, { ...validExternal(), department_visited: "Licensing" });
    assert.match(fields.department_visited, /department/);
  });

  it("limits free-text length", () => {
    const { fields } = validateAnswers(external, { ...validExternal(), problems: "x".repeat(2001) });
    assert.match(fields.problems, /2000/);
  });

  it("handles 'rate each department' with ratings and 'not used'", () => {
    const answers = {
      gender: "male", education: "degree", years_of_service: "6_10", position: "expert", age: "31_40",
      communication: 3, leadership_culture: 4, teamwork: 4, recognition: 2, training: 3, equipment: 3,
      inclusive_environment: 4, motivation: 4, work_life_balance: 3, workplace_culture: 4, inter_department_service: 3,
      department_service: { procurement_finance: 2, ict: "not_used", human_resources: 5 },
    };
    const { fields, rows } = validateAnswers(internal, answers);
    assert.deepEqual(fields, {});
    const dept = rows.filter((r) => r.question_key === "department_service");
    assert.equal(dept.length, 3);
    assert.deepEqual(dept.find((r) => r.item_key === "ict"), { question_key: "department_service", item_key: "ict", value_choice: "not_used" });

    const bad = validateAnswers(internal, { ...answers, department_service: { ict: 9, unknown_dept: 3 } });
    assert.match(bad.fields.department_service, /Each department/);
  });

  it("rejects answers that are not an object", () => {
    assert.ok(validateAnswers(external, [1, 2]).fields._form);
    assert.ok(validateAnswers(external, "x").fields._form);
  });
});
