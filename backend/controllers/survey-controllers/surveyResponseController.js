"use strict";

const { validate: isUuid } = require("uuid");
const {
  sequelize,
  Survey,
  SurveyVersion,
  SurveyRound,
  SurveyResponse,
  SurveyAnswer,
  SurveyParticipation,
  SurveyQrCode,
  SectorNode,
  User,
  UserType,
} = require("../../models");
const { validateAnswers } = require("../../services/survey/answerValidator");
const { dispatchSurveyWorkflows } = require("../../services/survey/workflowService");
const {
  isRoundOpen,
  localDateString,
  publicDefinition,
} = require("../../services/survey/surveyDefinition");

const surveyMeta = (survey) => ({
  code: survey.code,
  title: survey.title,
  title_am: survey.title_am,
  description: survey.description,
  description_am: survey.description_am,
});

const notFound = (res, message = "Survey not found.") =>
  res.status(404).json({ success: false, message });

const noOpenRound = (res) =>
  res.status(404).json({
    success: false,
    code: "NO_OPEN_ROUND",
    message: "This survey is not open at the moment.",
  });

const answerErrors = (res, fields) =>
  res.status(400).json({
    success: false,
    message: "Please check your answers.",
    fields,
  });

/** The open round of a survey right now, with its version (newest first). */
const findOpenRound = async (surveyId) => {
  const rounds = await SurveyRound.findAll({
    where: { survey_id: surveyId, status: "open" },
    include: [{ model: SurveyVersion, as: "version" }],
    order: [["created_at", "DESC"]],
  });
  return rounds.find((r) => isRoundOpen(r)) || null;
};

const findActiveQr = async (surveyId, code) => {
  if (!code) return null;
  return SurveyQrCode.findOne({
    where: { survey_id: surveyId, code: String(code).trim().toUpperCase(), is_active: true },
    include: [{ model: SectorNode, as: "department", attributes: ["sector_node_id", "name", "name_am", "is_active"] }],
  });
};

/** Saves one response and its answers inside an existing transaction. */
const saveResponse = async ({ round, departmentId, channel, rows }, transaction) => {
  const response = await SurveyResponse.create(
    {
      round_id: round.round_id,
      version_id: round.version_id,
      submitted_on: localDateString(),
      channel,
      sector_node_id: departmentId,
    },
    { transaction },
  );
  if (rows.length) {
    await SurveyAnswer.bulkCreate(
      rows.map((row) => ({ ...row, response_id: response.response_id })),
      { transaction },
    );
  }
};

/* ======================= Public (external survey, no login) ======================= */

// GET /api/surveys/public — all currently open external surveys & dynamic forms
const listPublicSurveys = async (req, res) => {
  try {
    const surveys = await Survey.findAll({
      where: { audience: "external", is_active: true },
      include: [{ model: SurveyRound, as: "rounds", where: { status: "open" }, required: true }],
      order: [["code", "ASC"]],
    });

    const openForms = [];
    for (const s of surveys) {
      const openRound = (s.rounds || []).find((r) => isRoundOpen(r));
      if (!openRound) continue;
      openForms.push({
        ...surveyMeta(s),
        round: { round_id: openRound.round_id, name: openRound.name, closes_at: openRound.closes_at },
      });
    }

    return res.json({ success: true, data: openForms });
  } catch (error) {
    console.error("listPublicSurveys error:", error);
    return res.status(500).json({ success: false, message: "Could not load public forms." });
  }
};

// GET /api/surveys/public/:code?qr=CODE
const getPublicSurvey = async (req, res) => {
  try {
    const survey = await Survey.findOne({
      where: { code: req.params.code, audience: "external", is_active: true },
    });
    if (!survey) return notFound(res);

    const round = await findOpenRound(survey.survey_id);
    if (!round) return noOpenRound(res);

    const qr = await findActiveQr(survey.survey_id, req.query.qr);
    const department =
      qr && qr.department?.is_active !== false
        ? {
            sector_node_id: qr.department.sector_node_id,
            name: qr.department.name,
            name_am: qr.department.name_am,
          }
        : null;

    return res.json({
      success: true,
      data: {
        survey: surveyMeta(survey),
        round: { round_id: round.round_id, name: round.name },
        definition: publicDefinition(round.version.definition),
        department,
      },
    });
  } catch (error) {
    console.error("getPublicSurvey error:", error);
    return res.status(500).json({ success: false, message: "Could not load the survey." });
  }
};

// POST /api/surveys/public/:code/responses  { round_id, answers, qr? }
const submitPublicResponse = async (req, res) => {
  try {
    const survey = await Survey.findOne({
      where: { code: req.params.code, audience: "external", is_active: true },
    });
    if (!survey) return notFound(res);

    const round = await SurveyRound.findOne({
      where: { round_id: req.body.round_id, survey_id: survey.survey_id },
      include: [{ model: SurveyVersion, as: "version" }],
    });
    if (!round || !isRoundOpen(round)) return noOpenRound(res);

    const qr = await findActiveQr(survey.survey_id, req.body.qr);
    const presetDepartmentId = qr ? qr.sector_node_id : null;

    const { fields, rows, departmentId } = validateAnswers(
      round.version.definition,
      req.body.answers,
      { presetDepartmentId },
    );
    if (Object.keys(fields).length) return answerErrors(res, fields);

    if (departmentId && !presetDepartmentId) {
      const department = await SectorNode.findOne({
        where: { sector_node_id: departmentId, is_active: true },
        attributes: ["sector_node_id"],
      });
      if (!department) {
        return answerErrors(res, { department_visited: "Choose a department from the list." });
      }
    }

    await sequelize.transaction((transaction) =>
      saveResponse(
        { round, departmentId, channel: qr ? "qr" : "web", rows },
        transaction,
      ),
    );

    dispatchSurveyWorkflows(round.version.definition, {
      surveyCode: req.params.code,
      roundId: round.round_id,
      answers: req.body.answers,
    });

    return res.status(201).json({ success: true, message: "Thank you. Your answers were recorded." });
  } catch (error) {
    console.error("submitPublicResponse error:", error);
    return res.status(500).json({ success: false, message: "Could not save your answers." });
  }
};

/* ======================= Staff (internal survey, logged in) ======================= */

const isInternalUser = async (userId) => {
  const user = await User.findByPk(userId, {
    attributes: ["user_id"],
    include: [{ model: UserType, as: "userType", attributes: ["name"] }],
  });
  return user?.userType?.name === "internal";
};

const loadStaffRound = async (roundId) => {
  if (!isUuid(roundId)) return null;
  return SurveyRound.findOne({
    where: { round_id: roundId },
    include: [
      { model: SurveyVersion, as: "version" },
      { model: Survey, as: "survey", where: { audience: "internal", is_active: true } },
    ],
  });
};

// GET /api/surveys/mine — open internal rounds for the signed-in staff member
const getMySurveys = async (req, res) => {
  try {
    if (!(await isInternalUser(req.user.user_id))) return res.json({ success: true, data: [] });

    const rounds = await SurveyRound.findAll({
      where: { status: "open" },
      include: [{ model: Survey, as: "survey", where: { audience: "internal", is_active: true } }],
      order: [["created_at", "DESC"]],
    });
    const open = rounds.filter((r) => isRoundOpen(r));
    const answered = await SurveyParticipation.findAll({
      where: { user_id: req.user.user_id, round_id: open.map((r) => r.round_id) },
      attributes: ["round_id"],
    });
    const answeredIds = new Set(answered.map((p) => p.round_id));

    return res.json({
      success: true,
      data: open.map((r) => ({
        round_id: r.round_id,
        name: r.name,
        opens_at: r.opens_at,
        closes_at: r.closes_at,
        survey: surveyMeta(r.survey),
        has_responded: answeredIds.has(r.round_id),
      })),
    });
  } catch (error) {
    console.error("getMySurveys error:", error);
    return res.status(500).json({ success: false, message: "Could not load surveys." });
  }
};

// GET /api/surveys/rounds/:roundId/form
const getStaffSurvey = async (req, res) => {
  try {
    if (!(await isInternalUser(req.user.user_id))) {
      return res.status(403).json({ success: false, message: "This survey is for Ministry staff." });
    }
    const round = await loadStaffRound(req.params.roundId);
    if (!round) return notFound(res);
    if (!isRoundOpen(round)) return noOpenRound(res);

    const responded = await SurveyParticipation.count({
      where: { round_id: round.round_id, user_id: req.user.user_id },
    });

    return res.json({
      success: true,
      data: {
        survey: surveyMeta(round.survey),
        round: { round_id: round.round_id, name: round.name, closes_at: round.closes_at },
        definition: publicDefinition(round.version.definition),
        has_responded: responded > 0,
      },
    });
  } catch (error) {
    console.error("getStaffSurvey error:", error);
    return res.status(500).json({ success: false, message: "Could not load the survey." });
  }
};

// POST /api/surveys/rounds/:roundId/responses  { answers }
const submitStaffResponse = async (req, res) => {
  try {
    if (!(await isInternalUser(req.user.user_id))) {
      return res.status(403).json({ success: false, message: "This survey is for Ministry staff." });
    }
    const round = await loadStaffRound(req.params.roundId);
    if (!round) return notFound(res);
    if (!isRoundOpen(round)) return noOpenRound(res);

    const { fields, rows } = validateAnswers(round.version.definition, req.body.answers);
    if (Object.keys(fields).length) return answerErrors(res, fields);

    // One transaction: "has answered" and the anonymous answers are saved together,
    // but in separate tables with no link between them.
    await sequelize.transaction(async (transaction) => {
      await SurveyParticipation.create(
        { round_id: round.round_id, user_id: req.user.user_id },
        { transaction },
      );
      await saveResponse({ round, departmentId: null, channel: "staff", rows }, transaction);
    });

    dispatchSurveyWorkflows(round.version.definition, {
      surveyCode: round.survey.code,
      roundId: round.round_id,
      answers: req.body.answers,
    });

    return res.status(201).json({ success: true, message: "Thank you. Your answers were recorded anonymously." });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({
        success: false,
        code: "ALREADY_RESPONDED",
        message: "You have already answered this survey round.",
      });
    }
    console.error("submitStaffResponse error:", error);
    return res.status(500).json({ success: false, message: "Could not save your answers." });
  }
};

module.exports = {
  listPublicSurveys,
  getPublicSurvey,
  submitPublicResponse,
  getMySurveys,
  getStaffSurvey,
  submitStaffResponse,
};
