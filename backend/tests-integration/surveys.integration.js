"use strict";

/**
 * Integration tests for the satisfaction survey module (and the user-secrets fix).
 *
 * Runs the real app in-process against the database configured in .env, creates
 * its own temporary rounds, users and roles, and deletes them afterwards.
 * Never run it against production.
 *
 *   npm run test:integration
 */

process.env.PORT = "0"; // random free ports
process.env.SOCKET_PORT = "0";
process.env.NODE_ENV = process.env.NODE_ENV || "development";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const fs = require("node:fs/promises");
const path = require("path");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const ExcelJS = require("exceljs");
const { solveChallenge } = require("altcha-lib");
const { deriveKey } = require("altcha-lib/algorithms/pbkdf2");

if (/prod/i.test(process.env.DB_NAME || "") || process.env.NODE_ENV === "production") {
  throw new Error("Refusing to run integration tests against a production database.");
}

const { appServer, io } = require(path.join(__dirname, "..", "app"));
const db = require(path.join(__dirname, "..", "models"));

const TAG = `it-${crypto.randomBytes(4).toString("hex")}`; // marks everything this run creates
const EXTERNAL_RATINGS = [
  "information_clarity", "staff_reception", "service_speed", "fairness_integrity",
  "staff_competence", "waiting_area", "complaint_handling", "overall_satisfaction",
];

let BASE;
const created = { rounds: [], qrCodes: [], users: [], roles: [] };
const ctx = {};

/* ---------------- helpers ---------------- */

const call = async (method, url, { token, body } = {}) => {
  const res = await fetch(BASE + url, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* binary or empty */ }
  return { status: res.status, json, text, headers: res.headers };
};

const captcha = async () => {
  const { json: challenge } = await call("GET", "/captcha/challenge");
  const solution = await solveChallenge({ challenge, deriveKey });
  return Buffer.from(JSON.stringify({
    challenge: { parameters: challenge.parameters, signature: challenge.signature },
    solution,
  })).toString("base64");
};

const tokenFor = (userId) => jwt.sign({ user_id: userId }, process.env.JWT_SECRET, { expiresIn: "10m" });

const select = (sql, replacements = {}) =>
  db.sequelize.query(sql, { replacements, type: db.sequelize.QueryTypes.SELECT });

const externalAnswers = (overall, gender) => ({
  gender, education: "degree", age: "31_40",
  information_clarity: 4, staff_reception: 5, service_speed: 2, fairness_integrity: 4,
  staff_competence: 4, waiting_area: 3, complaint_handling: 3, overall_satisfaction: overall,
  problems: `${TAG} problem ${gender}`,
});

/** Inserts a response straight into the database (for building larger result sets). */
const insertResponse = async (round, { dept = null, gender = "male", rating = 4, channel = "qr", text = null, date = "2027-01-15" }) => {
  const r = await db.SurveyResponse.create({
    round_id: round.round_id, version_id: round.version_id, submitted_on: date, channel, sector_node_id: dept,
  });
  await db.SurveyAnswer.bulkCreate([
    { response_id: r.response_id, question_key: "gender", value_choice: gender },
    ...EXTERNAL_RATINGS.map((k) => ({ response_id: r.response_id, question_key: k, value_number: rating })),
    ...(text ? [{ response_id: r.response_id, question_key: "problems", value_text: text }] : []),
  ]);
};

// Rounds use version 1 — the seeded official questionnaire — so the tests do not
// depend on whatever was last published in the survey builder.
const createRound = async (surveyCode, status = "open") => {
  const survey = await db.Survey.findOne({
    where: { code: surveyCode },
    include: [{ model: db.SurveyVersion, as: "versions", where: { version_number: 1 } }],
  });
  const round = await db.SurveyRound.create({
    survey_id: survey.survey_id, version_id: survey.versions[0].version_id, name: `${TAG} ${surveyCode}`, status,
  });
  created.rounds.push(round.round_id);
  return round;
};

const createUser = async (label, { permissions = [] } = {}) => {
  const internalType = await db.UserType.findOne({ where: { name: "internal" } });
  const user = await db.User.create({
    full_name: `${TAG} ${label}`,
    email: `${TAG}-${label}@example.test`,
    password: await bcrypt.hash(crypto.randomBytes(12).toString("hex"), 4),
    user_type_id: internalType.user_type_id,
    is_active: true,
    is_first_logged_in: false,
  });
  created.users.push(user.user_id);
  if (permissions.length) {
    const role = await db.Role.create({ name: `${TAG} ${label} role`, description: "integration test" });
    created.roles.push(role.role_id);
    for (const [resource, action] of permissions) {
      const perm = await db.Permission.findOne({ where: { resource, action } });
      await db.RolePermission.create({ role_id: role.role_id, permission_id: perm.permission_id });
    }
    await db.UserRoles.create({ user_id: user.user_id, role_id: role.role_id, assigned_by: user.user_id });
  }
  return user;
};

/* ---------------- setup / teardown ---------------- */

before(async () => {
  await new Promise((resolve) => (appServer.listening ? resolve() : appServer.once("listening", resolve)));
  BASE = `http://127.0.0.1:${appServer.address().port}/api`;
  await db.sequelize.authenticate();

  // Survey seeds must exist (npm run seed)
  const surveys = await db.Survey.count({ where: { code: ["internal_satisfaction", "external_satisfaction"] } });
  assert.equal(surveys, 2, "Run the survey seeder first (npm run seed).");

  const [admin] = await select(
    `SELECT u.user_id FROM users u JOIN user_roles ur ON ur.user_id = u.user_id
     JOIN roles r ON r.role_id = ur.role_id WHERE r.name = 'admin' LIMIT 1`);
  ctx.adminToken = tokenFor(admin.user_id);

  const [sectorA, sectorB] = await select("SELECT sector_node_id FROM sector_nodes WHERE is_active = true LIMIT 2");
  ctx.sectorA = sectorA.sector_node_id;
  ctx.sectorB = sectorB ? sectorB.sector_node_id : null;

  const staff = await createUser("staff");
  ctx.staff = staff;
  ctx.staffToken = tokenFor(staff.user_id);
  ctx.plainToken = ctx.staffToken; // no survey permissions
  const viewer = await createUser("viewer", { permissions: [["survey", "view_results"]] });
  ctx.viewerToken = tokenFor(viewer.user_id);
});

after(async () => {
  try {
    if (created.rounds.length) await db.SurveyRound.destroy({ where: { round_id: created.rounds } });
    if (created.qrCodes.length) await db.SurveyQrCode.destroy({ where: { qr_code_id: created.qrCodes } });
    if (created.users.length) {
      await db.UserRoles.destroy({ where: { user_id: created.users } });
      await db.SurveyParticipation.destroy({ where: { user_id: created.users } });
    }
    if (created.roles.length) {
      await db.RolePermission.destroy({ where: { role_id: created.roles } });
      await db.Role.destroy({ where: { role_id: created.roles } });
    }
    if (created.users.length) await db.User.destroy({ where: { user_id: created.users }, force: true });
    const [left] = await select(
      `SELECT (SELECT count(*)::int FROM survey_rounds WHERE name LIKE :tag) AS rounds,
              (SELECT count(*)::int FROM users WHERE email LIKE :tag) AS users`, { tag: `${TAG}%` });
    assert.deepEqual(left, { rounds: 0, users: 0 }, "integration test data was not fully removed");
  } finally {
    io.close();
    appServer.close();
    await db.sequelize.close();
  }
});

/* ---------------- anonymity by design (schema) ---------------- */

describe("anonymity: database design", () => {
  it("responses and answers have no user column and no link to the users table", async () => {
    const cols = await select(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_name IN ('survey_responses', 'survey_answers')`);
    assert.ok(cols.length > 0);
    assert.equal(cols.filter((c) => /user/i.test(c.column_name)).length, 0, JSON.stringify(cols));

    const fks = await select(
      `SELECT tc.table_name, ccu.table_name AS references_table
       FROM information_schema.table_constraints tc
       JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
       WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_name IN ('survey_responses', 'survey_answers')`);
    assert.equal(fks.filter((f) => f.references_table === "users").length, 0);
  });

  it("responses keep only the submission date, never a time", async () => {
    const cols = await select(
      `SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'survey_responses'`);
    const timeLike = cols.filter((c) => /timestamp|time/.test(c.data_type));
    assert.deepEqual(timeLike, []);
    assert.equal(cols.find((c) => c.column_name === "submitted_on").data_type, "date");
  });

  it("participation holds only round and user: no time, no link to a response", async () => {
    const cols = await select(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'survey_participation' ORDER BY column_name`);
    assert.deepEqual(cols.map((c) => c.column_name), ["participation_id", "round_id", "user_id"]);
  });
});

/* ---------------- public (external) survey ---------------- */

describe("public survey", () => {
  before(async () => {
    // Close any other open external round so ours is the one served
    ctx.reopen = await db.SurveyRound.findAll({
      where: { status: "open" },
      include: [{ model: db.Survey, as: "survey", where: { code: "external_satisfaction" } }],
    });
    for (const r of ctx.reopen) await r.update({ status: "closed" });
    ctx.extRound = await createRound("external_satisfaction");

    const qr = await call("POST", `/surveys/${ctx.extRound.survey_id}/qr-codes`, {
      token: ctx.adminToken, body: { sector_node_id: ctx.sectorA },
    });
    assert.ok([200, 201].includes(qr.status), qr.text);
    ctx.qr = qr.json.data;
    if (qr.status === 201) created.qrCodes.push(ctx.qr.qr_code_id);
  });

  after(async () => {
    for (const r of ctx.reopen) await r.update({ status: "open" });
  });

  it("loads with the QR department preset and without internal flags", async () => {
    const res = await call("GET", `/surveys/public/external_satisfaction?qr=${ctx.qr.code.toLowerCase()}`);
    assert.equal(res.status, 200);
    assert.equal(res.json.data.round.round_id, ctx.extRound.round_id);
    assert.equal(res.json.data.department.sector_node_id, ctx.sectorA);
    assert.ok(!res.text.includes("inIndex"));
  });

  it("refuses a submission without the CAPTCHA", async () => {
    const res = await call("POST", "/surveys/public/external_satisfaction/responses", {
      body: { round_id: ctx.extRound.round_id, answers: externalAnswers(4, "male") },
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.code, "CAPTCHA_FAILED");
  });

  it("returns every invalid answer as a field error", async () => {
    const res = await call("POST", "/surveys/public/external_satisfaction/responses", {
      body: { round_id: ctx.extRound.round_id, answers: { gender: "x", service_speed: 9 }, altcha: await captcha() },
    });
    assert.equal(res.status, 400);
    for (const key of ["gender", "service_speed", "overall_satisfaction", "department_visited"]) {
      assert.ok(res.json.fields[key], `missing field error for ${key}`);
    }
  });

  it("saves valid answers from a QR code with channel 'qr' and the QR department", async () => {
    for (const [overall, gender] of [[5, "male"], [4, "female"]]) {
      const res = await call("POST", "/surveys/public/external_satisfaction/responses", {
        body: { round_id: ctx.extRound.round_id, answers: externalAnswers(overall, gender), qr: ctx.qr.code, altcha: await captcha() },
      });
      assert.equal(res.status, 201, res.text);
    }
    const rows = await select(
      "SELECT channel, sector_node_id FROM survey_responses WHERE round_id = :id", { id: ctx.extRound.round_id });
    assert.equal(rows.length, 2);
    assert.ok(rows.every((r) => r.channel === "qr" && r.sector_node_id === ctx.sectorA));
  });

  it("a reused CAPTCHA token is refused", async () => {
    const token = await captcha();
    const first = await call("POST", "/surveys/public/external_satisfaction/responses", {
      body: { round_id: ctx.extRound.round_id, answers: externalAnswers(4, "male"), qr: ctx.qr.code, altcha: token },
    });
    const again = await call("POST", "/surveys/public/external_satisfaction/responses", {
      body: { round_id: ctx.extRound.round_id, answers: externalAnswers(4, "male"), qr: ctx.qr.code, altcha: token },
    });
    assert.equal(first.status, 201);
    assert.equal(again.json.code, "CAPTCHA_FAILED");
  });
});

/* ---------------- results: anonymity rules ---------------- */

describe("survey reporting privacy", () => {
  before(async () => {
    ctx.resRound = await createRound("external_satisfaction", "closed");
    // 12 at sector A (10 male, 2 female); 3 at sector B
    for (let i = 0; i < 10; i++) await insertResponse(ctx.resRound, { dept: ctx.sectorA, gender: "male", rating: 5, text: `${TAG} text ${i}` });
    for (let i = 0; i < 2; i++) await insertResponse(ctx.resRound, { dept: ctx.sectorA, gender: "female", rating: 2 });
    for (let i = 0; i < 3; i++) await insertResponse(ctx.resRound, { dept: ctx.sectorB, gender: "male", rating: 3 });
  });



  it("keeps aggregate results available and hides individual responses under five", async () => {
    const small = await createRound("external_satisfaction", "closed");
    for (let i = 0; i < 4; i++) await insertResponse(small, { dept: ctx.sectorA });
    const aggregate = await call("GET", `/surveys/rounds/${small.round_id}/results`, { token: ctx.adminToken });
    assert.equal(aggregate.status, 200, aggregate.text);
    assert.equal(aggregate.json.data.suppressed, false);

    const individual = await call("GET", `/surveys/rounds/${small.round_id}/submissions`, { token: ctx.adminToken });
    assert.equal(individual.status, 200, individual.text);
    assert.equal(individual.json.suppressed, true);
    assert.deepEqual(individual.json.data, []);
  });

  it("protects small departments even in an unfiltered submissions view", async () => {
    if (!ctx.sectorB) return;
    const all = await call("GET", `/surveys/rounds/${ctx.resRound.round_id}/submissions`, { token: ctx.adminToken });
    assert.equal(all.status, 200, all.text);
    assert.equal(all.json.meta.total, 12);
    const filtered = await call("GET", `/surveys/rounds/${ctx.resRound.round_id}/submissions?department=${ctx.sectorB}`, { token: ctx.adminToken });
    assert.equal(filtered.status, 200, filtered.text);
    assert.equal(filtered.json.suppressed, true);
  });

  it("written answers cannot be filtered by a demographic group", async () => {
    const all = await call("GET", `/surveys/rounds/${ctx.resRound.round_id}/answers?question=problems`, { token: ctx.adminToken });
    const filtered = await call("GET", `/surveys/rounds/${ctx.resRound.round_id}/answers?question=problems&gender=female&groupBy=gender`, { token: ctx.adminToken });
    assert.equal(all.status, 200);
    assert.equal(filtered.json.meta.total, all.json.meta.total);
  });

  it("suppresses narrow searches and applies the same policy to individual exports", async () => {
    const answers = await call("GET", `/surveys/rounds/${ctx.resRound.round_id}/answers?question=problems&search=text%200`, { token: ctx.adminToken });
    assert.equal(answers.status, 200, answers.text);
    assert.equal(answers.json.suppressed, true);
    const json = await call("GET", `/surveys/rounds/${ctx.resRound.round_id}/export?format=json`, { token: ctx.adminToken });
    assert.equal(json.status, 200, json.text);
    assert.equal(json.json.responses.length, 12);
    const res = await fetch(`${BASE}/surveys/rounds/${ctx.resRound.round_id}/export`, { headers: { authorization: `Bearer ${ctx.adminToken}` } });
    assert.equal(res.status, 200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await res.arrayBuffer()));
    assert.equal(wb.getWorksheet("Written answers").rowCount, 11);
  });
});

/* ---------------- staff (internal) survey ---------------- */

describe("staff survey", () => {
  before(async () => {
    ctx.reopenInternal = await db.SurveyRound.findAll({
      where: { status: "open" },
      include: [{ model: db.Survey, as: "survey", where: { code: "internal_satisfaction" } }],
    });
    for (const r of ctx.reopenInternal) await r.update({ status: "closed" });
    ctx.intRound = await createRound("internal_satisfaction");
  });
  after(async () => {
    for (const r of ctx.reopenInternal) await r.update({ status: "open" });
  });

  const staffAnswers = {
    gender: "male", education: "degree", years_of_service: "6_10", position: "expert", age: "31_40",
    communication: 3, leadership_culture: 4, teamwork: 4, recognition: 2, training: 3, equipment: 3,
    inclusive_environment: 4, motivation: 4, work_life_balance: 3, workplace_culture: 4, inter_department_service: 3,
    department_service: { ict: "not_used", human_resources: 4 },
    improvement_suggestions: `${TAG} suggestion`,
  };

  it("staff see the open round as not yet answered", async () => {
    const res = await call("GET", "/surveys/mine", { token: ctx.staffToken });
    assert.equal(res.json.data.find((r) => r.round_id === ctx.intRound.round_id)?.has_responded, false);
  });

  it("accepts one answer per person and refuses a second", async () => {
    const first = await call("POST", `/surveys/rounds/${ctx.intRound.round_id}/responses`, { token: ctx.staffToken, body: { answers: staffAnswers } });
    const second = await call("POST", `/surveys/rounds/${ctx.intRound.round_id}/responses`, { token: ctx.staffToken, body: { answers: staffAnswers } });
    assert.equal(first.status, 201, first.text);
    assert.equal(second.status, 409);
    assert.equal(second.json.code, "ALREADY_RESPONDED");
    const mine = await call("GET", "/surveys/mine", { token: ctx.staffToken });
    assert.equal(mine.json.data.find((r) => r.round_id === ctx.intRound.round_id).has_responded, true);
  });

  it("stores exactly one participation and one unlinked response", async () => {
    const [counts] = await select(
      `SELECT (SELECT count(*)::int FROM survey_participation WHERE round_id = :id) AS participation,
              (SELECT count(*)::int FROM survey_responses WHERE round_id = :id) AS responses`, { id: ctx.intRound.round_id });
    assert.deepEqual(counts, { participation: 1, responses: 1 });
    const [resp] = await select("SELECT channel, sector_node_id FROM survey_responses WHERE round_id = :id", { id: ctx.intRound.round_id });
    assert.equal(resp.channel, "staff");
    assert.equal(resp.sector_node_id, null);
  });

  it("staff written answers show the month only after reaching the response minimum", async () => {
    const round = await createRound("internal_satisfaction", "closed");
    for (let i = 0; i < 5; i++) {
      const response = await db.SurveyResponse.create({
        round_id: round.round_id, version_id: round.version_id,
        submitted_on: "2027-01-15", channel: "staff",
      });
      await db.SurveyAnswer.create({
        response_id: response.response_id, question_key: "improvement_suggestions", value_text: `${TAG} suggestion ${i}`,
      });
    }
    const res = await call("GET", `/surveys/rounds/${round.round_id}/answers?question=improvement_suggestions`, { token: ctx.adminToken });
    assert.equal(res.status, 200);
    assert.match(res.json.data[0].period, /^\d{4}-\d{2}$/);
  });

  it("a closed round refuses answers", async () => {
    const closed = await createRound("internal_satisfaction", "closed");
    const res = await call("POST", `/surveys/rounds/${closed.round_id}/responses`, { token: ctx.staffToken, body: { answers: staffAnswers } });
    assert.equal(res.status, 404);
    assert.equal(res.json.code, "NO_OPEN_ROUND");
  });
});

/* ---------------- permissions ---------------- */

describe("permissions", () => {
  it("management and results need login", async () => {
    for (const url of ["/surveys", "/surveys/rounds/00000000-0000-4000-8000-000000000000/results"]) {
      assert.equal((await call("GET", url)).status, 401, url);
    }
  });

  it("staff without survey permissions cannot manage or see results", async () => {
    const round = ctx.resRound.round_id;
    assert.equal((await call("GET", "/surveys", { token: ctx.plainToken })).status, 403);
    assert.equal((await call("GET", `/surveys/rounds/${round}/results`, { token: ctx.plainToken })).status, 403);
    assert.equal((await fetch(`${BASE}/surveys/rounds/${round}/export`, { headers: { authorization: `Bearer ${ctx.plainToken}` } })).status, 403);
  });

  it("a results-only user can list surveys and read results, but not manage", async () => {
    assert.equal((await call("GET", "/surveys", { token: ctx.viewerToken })).status, 200);
    assert.equal((await call("GET", `/surveys/rounds/${ctx.resRound.round_id}/results`, { token: ctx.viewerToken })).status, 200);
    const create = await call("POST", `/surveys/${ctx.resRound.survey_id}/rounds`, { token: ctx.viewerToken, body: { name: "nope" } });
    assert.equal(create.status, 403);
  });

  it("only one round per survey can be open", async () => {
    const extra = await createRound("external_satisfaction", "draft");
    const open = await db.SurveyRound.findOne({ where: { survey_id: extra.survey_id, status: "open" } });
    if (!open) return; // nothing open right now
    const res = await call("PATCH", `/surveys/rounds/${extra.round_id}/status`, { token: ctx.adminToken, body: { status: "open" } });
    assert.equal(res.status, 409);
  });
});

/* ---------------- regression: user secrets never leave the API ---------------- */

describe("user secrets (security fix)", () => {
  it("sector user lists need login", async () => {
    assert.equal((await call("GET", `/sector-nodes/users/${ctx.sectorA}`)).status, 401);
    assert.equal((await call("GET", `/sector-nodes/children-users/${ctx.sectorA}`)).status, 401);
  });

  it("no response contains password hashes or reset codes", async () => {
    for (const url of ["/users?limit=50", `/users/${ctx.staff.user_id}`, "/profile/me", `/sector-nodes/users/${ctx.sectorA}`]) {
      const res = await call("GET", url, { token: ctx.adminToken });
      assert.equal(res.status, 200, url);
      assert.ok(!/"password"|"otp"|"otp_expiry"/.test(res.text), `secret field in ${url}`);
    }
  });
});

/* ---------------- complaint lifecycle and protected attachments ---------------- */

describe("reopened complaints", () => {
  it("preserves both resolutions and rejects a decision on the older one", async () => {
    const owner = await createUser("case-owner", { permissions: [["complaint", "read_own"]] });
    const ownerToken = tokenFor(owner.user_id);
    const [type, category] = await Promise.all([
      db.UserType.findOne({ where: { name: "external" } }),
      db.ComplaintCategory.findOne({ where: { type: "external" } }),
    ]);
    const ticket = `${TAG}-RESOLUTION`.toUpperCase();
    const complaint = await db.Complaint.create({
      ticketing_code: ticket, compliant_type_id: type.user_type_id, compliant_user_id: owner.user_id,
      category_id: category.category_id, description: "Test case description", request: "Resolve the problem",
      accepted_by_user_id: ctx.staff.user_id, status: "in_progress",
    });
    try {
      const resolve = (reason) => call("POST", "/complaint-resolutions", {
        token: ctx.adminToken, body: { complaint_id: complaint.complaint_id, reason },
      });
      const first = await resolve("First attempt at resolving the complaint");
      assert.equal(first.status, 201, first.text);
      const reject = await call("POST", "/complaints/reject-resolution", {
        token: ownerToken,
        body: { complaint_id: complaint.complaint_id, resolution_id: first.json.data.resolution_id },
      });
      assert.equal(reject.status, 200, reject.text);
      assert.equal(reject.json.data.status, "in_progress");

      const second = await resolve("Second attempt at resolving the complaint");
      assert.equal(second.status, 201, second.text);
      const confirm = (resolution_id) => call("POST", "/complaints/confirm-resolution", {
        token: ownerToken, body: { complaint_id: complaint.complaint_id, resolution_id },
      });
      assert.equal((await confirm(first.json.data.resolution_id)).status, 409);
      const closed = await confirm(second.json.data.resolution_id);
      assert.equal(closed.status, 200, closed.text);
      assert.equal(closed.json.data.status, "closed");

      const track = await call("GET", `/complaints/ticketing_code/${ticket}`);
      assert.equal(track.status, 200, track.text);
      assert.deepEqual(track.json.data.resolution.map((entry) => entry.resolution_id), [
        first.json.data.resolution_id, second.json.data.resolution_id,
      ]);
    } finally {
      await db.Notification.destroy({ where: { related_entity_id: complaint.complaint_id } });
      await complaint.destroy({ force: true });
    }
  });
});

describe("attachment and feedback permissions", () => {
  it("downloads only with a scoped grant and allows only the uploader to delete an unlinked file", async () => {
    const uploads = new FormData();
    uploads.append("files", new Blob(["attachment fixture"], { type: "text/csv" }), "fixture.csv");
    const response = await fetch(`${BASE}/attachments`, { method: "POST", body: uploads });
    const body = await response.json();
    assert.equal(response.status, 201, JSON.stringify(body));
    const attachment = body.attachments[0];
    try {
      const link = new URL(attachment.file_path, BASE).href;
      assert.equal((await fetch(new URL(`/uploads/attachments/${attachment.file_name}`, BASE))).status, 404);
      const download = await fetch(link);
      assert.equal(download.status, 200);
      assert.equal(await download.text(), "attachment fixture");
      assert.equal((await call("GET", `/attachments/${attachment.attachment_id}/file?token=${attachment.claim_token}`)).status, 404);
      assert.equal((await call("DELETE", `/attachments/${attachment.attachment_id}`, { token: ctx.plainToken })).status, 404);

      const category = await db.ComplaintCategory.findOne({ where: { type: "external" } });
      const complaintBody = {
        category_id: category.category_id,
        sector_node_id: ctx.sectorA,
        description: "Public complaint with an evidence attachment",
        is_anonymous: true,
        attachment_ids: [attachment.attachment_id],
      };
      const unclaimed = await call("POST", "/complaints", { body: { ...complaintBody, altcha: await captcha() } });
      assert.equal(unclaimed.status, 400, unclaimed.text);
      const submitted = await call("POST", "/complaints", {
        body: {
          ...complaintBody,
          altcha: await captcha(),
          attachment_claims: { [attachment.attachment_id]: attachment.claim_token },
        },
      });
      assert.equal(submitted.status, 201, submitted.text);
      const { complaint_id, ticketing_code } = submitted.json.data;
      try {
        const tracked = await call("GET", `/complaints/ticketing_code/${ticketing_code}`);
        assert.equal(tracked.status, 200, tracked.text);
        const protectedUrl = tracked.json.data.attachments[0].attachment.file_path;
        assert.equal((await fetch(new URL(protectedUrl, BASE))).status, 200);
        const used = await call("DELETE", `/attachments/${attachment.attachment_id}`, { body: { claim_token: attachment.claim_token } });
        assert.equal(used.status, 404);
      } finally {
        await db.Notification.destroy({ where: { related_entity_id: complaint_id } });
        await db.Complaint.destroy({ where: { complaint_id }, force: true });
      }
    } finally {
      const deleted = await call("DELETE", `/attachments/${attachment.attachment_id}`, { body: { claim_token: attachment.claim_token } });
      assert.equal(deleted.status, 200, deleted.text);
      const file = path.join(__dirname, "../uploads/attachments", path.basename(attachment.file_name));
      assert.equal(await fs.stat(file).then(() => true, () => false), false);
    }
  });

  it("checks feedback write and export permissions and excludes deleted rows", async () => {
    const reader = await createUser("feedback-reader", { permissions: [["feedback", "read"]] });
    const writer = await createUser("feedback-sector-writer", {
      permissions: [["feedback", "update"], ["feedback", "delete"]],
    });
    await writer.update({ sector_node_id: ctx.sectorB || ctx.sectorA });
    const writerToken = tokenFor(writer.user_id);
    const token = tokenFor(reader.user_id);
    const feedback = await db.Feedback.create({
      sector_node_id: ctx.sectorA, full_name: "Fixture identity", feedback: `=${TAG} (fixture)`, rating: 4,
    });
    const endpoint = `/feedbacks/${feedback.feedback_id}`;
    const exportUrl = `/feedbacks/export?search=${TAG}&min_rating=4`;
    try {
      assert.equal((await call("PUT", endpoint, { token, body: { rating: 5 } })).status, 403);
      assert.equal((await call("DELETE", endpoint, { token })).status, 403);
      assert.equal((await call("PUT", endpoint, { token: writerToken, body: { rating: 5 } })).status, 403);
      assert.equal((await call("DELETE", endpoint, { token: writerToken })).status, 403);
      assert.equal((await call("GET", exportUrl, { token })).status, 403);
      const exported = await call("GET", exportUrl, { token: ctx.adminToken });
      assert.equal(exported.status, 200, exported.text);
      assert.match(exported.text, /Date,Sector,Rating,Feedback/);
      assert.ok(exported.text.includes(`'=${TAG}`));
      assert.ok(!exported.text.includes("Fixture identity"));
      assert.equal((await call("DELETE", endpoint, { token: ctx.adminToken })).status, 200);
      const afterDelete = await call("GET", exportUrl, { token: ctx.adminToken });
      assert.equal(afterDelete.status, 200, afterDelete.text);
      assert.ok(!afterDelete.text.includes(TAG));
    } finally {
      await feedback.destroy({ force: true });
    }
  });
});
