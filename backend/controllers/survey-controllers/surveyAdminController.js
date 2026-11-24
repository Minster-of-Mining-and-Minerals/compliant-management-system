"use strict";

const crypto = require("crypto");
const { Op } = require("sequelize");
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
const { computeResults } = require("../../services/survey/resultsService");
const { buildResultsWorkbook } = require("../../services/survey/exportWorkbook");
const { allQuestions } = require("../../services/survey/surveyDefinition");

const notFound = (res, message = "Not found.") => res.status(404).json({ success: false, message });

const latestVersion = (surveyId, transaction) =>
  SurveyVersion.findOne({
    where: { survey_id: surveyId },
    order: [["version_number", "DESC"]],
    transaction,
  });

/** Active internal staff: the denominator of the internal response rate. */
const countActiveStaff = () =>
  User.count({
    where: { is_active: true },
    include: [{ model: UserType, as: "userType", where: { name: "internal" }, attributes: [] }],
  });

/* ============================ Surveys & rounds ============================ */

// GET /api/surveys
const listSurveys = async (req, res) => {
  try {
    const surveys = await Survey.findAll({
      include: [
        { model: SurveyRound, as: "rounds" },
        { model: SurveyVersion, as: "versions", attributes: ["version_id", "version_number"] },
      ],
      order: [["code", "ASC"], [{ model: SurveyRound, as: "rounds" }, "created_at", "DESC"]],
    });

    const roundIds = surveys.flatMap((s) => s.rounds.map((r) => r.round_id));
    const [responseCounts, participationCounts, activeStaff] = await Promise.all([
      SurveyResponse.findAll({
        where: { round_id: roundIds },
        attributes: ["round_id", [sequelize.fn("COUNT", sequelize.col("response_id")), "n"]],
        group: ["round_id"],
        raw: true,
      }),
      SurveyParticipation.findAll({
        where: { round_id: roundIds },
        attributes: ["round_id", [sequelize.fn("COUNT", sequelize.col("participation_id")), "n"]],
        group: ["round_id"],
        raw: true,
      }),
      countActiveStaff(),
    ]);
    const responsesBy = Object.fromEntries(responseCounts.map((r) => [r.round_id, Number(r.n)]));
    const participationBy = Object.fromEntries(participationCounts.map((r) => [r.round_id, Number(r.n)]));

    return res.json({
      success: true,
      data: surveys.map((s) => ({
        survey_id: s.survey_id,
        code: s.code,
        audience: s.audience,
        title: s.title,
        title_am: s.title_am,
        is_active: s.is_active,
        latest_version: Math.max(0, ...s.versions.map((v) => v.version_number)),
        rounds: s.rounds.map((r) => ({
          round_id: r.round_id,
          name: r.name,
          status: r.status,
          opens_at: r.opens_at,
          closes_at: r.closes_at,
          created_at: r.created_at,
          responses: responsesBy[r.round_id] || 0,
          // Internal: how many of the active staff have answered
          ...(s.audience === "internal"
            ? { participants: participationBy[r.round_id] || 0, eligible_staff: activeStaff }
            : {}),
        })),
      })),
    });
  } catch (error) {
    console.error("listSurveys error:", error);
    return res.status(500).json({ success: false, message: "Could not load surveys." });
  }
};

// POST /api/surveys/:surveyId/rounds  { name, opens_at?, closes_at? }
const createRound = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const survey = await Survey.findByPk(req.params.surveyId);
    if (!survey) return notFound(res, "Survey not found.");

    const version = await latestVersion(survey.survey_id);
    if (!version) return res.status(409).json({ success: false, message: "This survey has no questions yet." });

    const round = await SurveyRound.create({
      survey_id: survey.survey_id,
      version_id: version.version_id,
      name: req.body.name,
      opens_at: req.body.opens_at || null,
      closes_at: req.body.closes_at || null,
      status: "draft",
      created_by: req.user.user_id,
    });
    return res.status(201).json({ success: true, data: round });
  } catch (error) {
    console.error("createRound error:", error);
    return res.status(500).json({ success: false, message: "Could not create the round." });
  }
};

// PATCH /api/surveys/rounds/:roundId/status  { status: "open" | "closed" }
const updateRoundStatus = async (req, res) => {
  try {
    if (!isUuid(req.params.roundId)) return notFound(res, "Round not found.");
    const result = await sequelize.transaction(async (transaction) => {
      const round = await SurveyRound.findByPk(req.params.roundId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!round) return { status: 404, body: { success: false, message: "Round not found." } };

      const next = req.body.status;
      if (round.status === next) return { status: 200, body: { success: true, data: round } };

      if (next === "open") {
        // One open round per survey, so results never mix two periods
        const otherOpen = await SurveyRound.count({
          where: { survey_id: round.survey_id, status: "open", round_id: { [Op.ne]: round.round_id } },
          transaction,
        });
        if (otherOpen) {
          return {
            status: 409,
            body: {
              success: false,
              code: "ANOTHER_ROUND_OPEN",
              message: "Another round of this survey is already open. Close it first.",
            },
          };
        }
      }

      await round.update({ status: next, updated_at: new Date() }, { transaction });
      return { status: 200, body: { success: true, data: round } };
    });
    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error("updateRoundStatus error:", error);
    return res.status(500).json({ success: false, message: "Could not change the round status." });
  }
};

/* ================================ QR codes ================================ */

// Same look-alike-free alphabet as ticket codes (no 0/O, 1/I/L)
const QR_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newQrCode = () =>
  Array.from({ length: 10 }, () => QR_ALPHABET[crypto.randomInt(QR_ALPHABET.length)]).join("");

const qrPayload = (qr) => ({
  qr_code_id: qr.qr_code_id,
  code: qr.code,
  is_active: qr.is_active,
  department: qr.department
    ? { sector_node_id: qr.department.sector_node_id, name: qr.department.name, name_am: qr.department.name_am }
    : null,
});

// GET /api/surveys/:surveyId/qr-codes
const listQrCodes = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const codes = await SurveyQrCode.findAll({
      where: { survey_id: req.params.surveyId },
      include: [{ model: SectorNode, as: "department", attributes: ["sector_node_id", "name", "name_am"] }],
      order: [["created_at", "ASC"]],
    });
    return res.json({ success: true, data: codes.map(qrPayload) });
  } catch (error) {
    console.error("listQrCodes error:", error);
    return res.status(500).json({ success: false, message: "Could not load QR codes." });
  }
};

// POST /api/surveys/:surveyId/qr-codes  { sector_node_id }
const createQrCode = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const survey = await Survey.findByPk(req.params.surveyId);
    if (!survey || survey.audience !== "external") {
      return notFound(res, "QR codes are only for public surveys.");
    }
    const department = await SectorNode.findOne({
      where: { sector_node_id: req.body.sector_node_id, is_active: true },
    });
    if (!department) {
      return res.status(400).json({
        success: false,
        message: "Choose a department from the list.",
        fields: { sector_node_id: "Choose a department from the list." },
      });
    }

    // One active code per department: printing a second poster reuses it
    let qr = await SurveyQrCode.findOne({
      where: { survey_id: survey.survey_id, sector_node_id: department.sector_node_id, is_active: true },
    });
    let created = false;
    if (!qr) {
      for (let attempt = 0; attempt < 5 && !qr; attempt++) {
        try {
          qr = await SurveyQrCode.create({
            survey_id: survey.survey_id,
            sector_node_id: department.sector_node_id,
            code: newQrCode(),
          });
          created = true;
        } catch (e) {
          if (e.name !== "SequelizeUniqueConstraintError") throw e;
        }
      }
    }
    qr.department = department;
    return res.status(created ? 201 : 200).json({ success: true, data: qrPayload(qr) });
  } catch (error) {
    console.error("createQrCode error:", error);
    return res.status(500).json({ success: false, message: "Could not create the QR code." });
  }
};

// PATCH /api/surveys/qr-codes/:qrCodeId  { is_active }
const updateQrCode = async (req, res) => {
  try {
    if (!isUuid(req.params.qrCodeId)) return notFound(res, "QR code not found.");
    const qr = await SurveyQrCode.findByPk(req.params.qrCodeId, {
      include: [{ model: SectorNode, as: "department", attributes: ["sector_node_id", "name", "name_am"] }],
    });
    if (!qr) return notFound(res, "QR code not found.");
    await qr.update({ is_active: req.body.is_active, updated_at: new Date() });
    return res.json({ success: true, data: qrPayload(qr) });
  } catch (error) {
    console.error("updateQrCode error:", error);
    return res.status(500).json({ success: false, message: "Could not update the QR code." });
  }
};

/* ================================ Results ================================ */

const loadRoundWithSurvey = (roundId) =>
  SurveyRound.findOne({
    where: { round_id: roundId },
    include: [
      { model: Survey, as: "survey" },
      { model: SurveyVersion, as: "version" },
    ],
  });

const loadResponses = async (roundId, departmentId) => {
  const where = { round_id: roundId };
  if (departmentId) where.sector_node_id = departmentId;
  const responses = await SurveyResponse.findAll({
    where,
    attributes: ["response_id", "sector_node_id", "channel"],
    include: [
      {
        model: SurveyAnswer,
        as: "answers",
        attributes: ["question_key", "item_key", "value_number", "value_choice"],
      },
    ],
  });
  return responses.map((r) => r.get({ plain: true }));
};

// GET /api/surveys/rounds/:roundId/results?groupBy=gender&department=<id>&compare=<roundId>
const getRoundResults = async (req, res) => {
  try {
    if (!isUuid(req.params.roundId)) return notFound(res, "Round not found.");
    const round = await loadRoundWithSurvey(req.params.roundId);
    if (!round) return notFound(res, "Round not found.");

    const departmentId = isUuid(req.query.department || "") ? req.query.department : null;
    const responses = await loadResponses(round.round_id, departmentId);

    let compareWith;
    let compareRound = null;
    if (isUuid(req.query.compare || "") && req.query.compare !== round.round_id) {
      compareRound = await SurveyRound.findOne({
        where: { round_id: req.query.compare, survey_id: round.survey_id },
      });
      if (compareRound) compareWith = await loadResponses(compareRound.round_id, departmentId);
    }

    const results = computeResults(round.version.definition, responses, {
      groupBy: typeof req.query.groupBy === "string" ? req.query.groupBy : undefined,
      compareWith,
    });

    // Department names for the "by department" list
    const ids = results.byDepartment.map((d) => d.sectorNodeId).filter(Boolean);
    if (ids.length) {
      const nodes = await SectorNode.findAll({
        where: { sector_node_id: ids },
        attributes: ["sector_node_id", "name", "name_am"],
      });
      const byId = Object.fromEntries(nodes.map((n) => [n.sector_node_id, n]));
      results.byDepartment = results.byDepartment.map((d) => ({
        ...d,
        name: d.sectorNodeId ? byId[d.sectorNodeId]?.name ?? null : null,
        name_am: d.sectorNodeId ? byId[d.sectorNodeId]?.name_am ?? null : null,
      }));
    }

    return res.json({
      success: true,
      data: {
        survey: { survey_id: round.survey.survey_id, code: round.survey.code, audience: round.survey.audience, title: round.survey.title, title_am: round.survey.title_am },
        round: { round_id: round.round_id, name: round.name, status: round.status },
        compare_round: compareRound ? { round_id: compareRound.round_id, name: compareRound.name } : null,
        scale: round.version.definition.scale,
        // Lets the dashboard offer "break down by" and the written-answer tabs
        questions: {
          choice: allQuestions(round.version.definition)
            .filter((q) => q.type === "single_choice")
            .map((q) => ({ key: q.key, label: q.label })),
          text: allQuestions(round.version.definition)
            .filter((q) => q.type === "text")
            .map((q) => ({ key: q.key, label: q.label })),
        },
        ...results,
      },
    });
  } catch (error) {
    console.error("getRoundResults error:", error);
    return res.status(500).json({ success: false, message: "Could not calculate the results." });
  }
};

// GET /api/surveys/rounds/:roundId/answers?question=<text question>&department=&search=&page=&limit=
const getTextAnswers = async (req, res) => {
  try {
    if (!isUuid(req.params.roundId)) return notFound(res, "Round not found.");
    const round = await loadRoundWithSurvey(req.params.roundId);
    if (!round) return notFound(res, "Round not found.");

    const question = allQuestions(round.version.definition).find(
      (q) => q.key === req.query.question && q.type === "text",
    );
    if (!question) {
      return res.status(400).json({ success: false, message: "Choose one of the written questions." });
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const responseWhere = { round_id: round.round_id };
    if (isUuid(req.query.department || "")) responseWhere.sector_node_id = req.query.department;

    const answerWhere = { question_key: question.key, value_text: { [Op.ne]: "" } };
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    if (search) answerWhere.value_text = { [Op.iLike]: `%${search.replace(/[%_\\]/g, "\\$&")}%` };

    const { rows, count } = await SurveyAnswer.findAndCountAll({
      where: answerWhere,
      attributes: ["value_text"],
      include: [
        {
          model: SurveyResponse,
          as: "response",
          where: responseWhere,
          attributes: ["submitted_on", "sector_node_id"],
          include: [{ model: SectorNode, as: "department", attributes: ["name", "name_am"] }],
        },
      ],
      // Random-looking but stable order: never the order people submitted in
      order: [["answer_id", "ASC"]],
      limit,
      offset: (page - 1) * limit,
    });

    const isInternal = round.survey.audience === "internal";
    return res.json({
      success: true,
      data: rows.map((a) => ({
        text: a.value_text,
        // Internal answers show only the month, so a date cannot point to a person
        period: isInternal ? String(a.response.submitted_on).slice(0, 7) : a.response.submitted_on,
        department: a.response.department
          ? { name: a.response.department.name, name_am: a.response.department.name_am }
          : null,
      })),
      meta: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
    });
  } catch (error) {
    console.error("getTextAnswers error:", error);
    return res.status(500).json({ success: false, message: "Could not load the answers." });
  }
};

// GET /api/surveys/rounds/:roundId/export?department=<id>  → .xlsx
const exportRoundResults = async (req, res) => {
  try {
    if (!isUuid(req.params.roundId)) return notFound(res, "Round not found.");
    const round = await loadRoundWithSurvey(req.params.roundId);
    if (!round) return notFound(res, "Round not found.");

    const departmentId = isUuid(req.query.department || "") ? req.query.department : null;
    const where = { round_id: round.round_id };
    if (departmentId) where.sector_node_id = departmentId;
    const responses = (
      await SurveyResponse.findAll({
        where,
        attributes: ["response_id", "sector_node_id", "channel", "submitted_on"],
        include: [{ model: SurveyAnswer, as: "answers", attributes: ["question_key", "item_key", "value_number", "value_choice", "value_text"] }],
      })
    ).map((r) => r.get({ plain: true }));

    const ids = [...new Set(responses.map((r) => r.sector_node_id).filter(Boolean).concat(departmentId ? [departmentId] : []))];
    const nodes = ids.length
      ? await SectorNode.findAll({ where: { sector_node_id: ids }, attributes: ["sector_node_id", "name", "name_am"] })
      : [];
    const departmentNames = new Map(nodes.map((n) => [n.sector_node_id, { name: n.name, name_am: n.name_am }]));

    const workbook = await buildResultsWorkbook({
      survey: round.survey,
      round,
      definition: round.version.definition,
      responses,
      departmentNames,
      departmentFilterName: departmentId ? departmentNames.get(departmentId)?.name || null : null,
    });

    const safe = (s) => String(s).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-|-$/g, "");
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${safe(round.survey.code)}-${safe(round.name)}.xlsx"`);
    res.setHeader("Cache-Control", "no-store");
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("exportRoundResults error:", error);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, message: "Could not create the export." });
    }
    res.end();
  }
};

module.exports = {
  exportRoundResults,
  listSurveys,
  createRound,
  updateRoundStatus,
  listQrCodes,
  createQrCode,
  updateQrCode,
  getRoundResults,
  getTextAnswers,
};
