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
  ComplaintCategory,
  User,
  UserType,
} = require("../../models");
const { computeResults } = require("../../services/survey/resultsService");
const { buildResultsWorkbook } = require("../../services/survey/exportWorkbook");
const { buildDynamicCsv, buildDynamicJson } = require("../../services/survey/exportService");
const { allQuestions } = require("../../services/survey/surveyDefinition");
const { MIN_RESPONSE_GROUP_SIZE, reportingDefinition, reportableSectors } = require("../../services/survey/reportingPrivacy");
const { fieldChanges, recordAdminEvent } = require("../../services/adminAuditService");

const notFound = (res, message = "Not found.") => res.status(404).json({ success: false, message });

const latestVersion = (surveyId, transaction) =>
  SurveyVersion.findOne({
    where: { survey_id: surveyId },
    order: [["version_number", "DESC"]],
    transaction,
  });

const formEvent = (actor, action, survey, transaction, details) =>
  recordAdminEvent(actor, action, { type: "form", id: survey.survey_id, name: survey.title }, transaction, details);

const roundEvent = (actor, action, round, before, transaction) =>
  recordAdminEvent(actor, action, { type: "round", id: round.round_id, name: round.name }, transaction, {
    changes: fieldChanges({ status: before }, { status: round.status }),
  });

async function publishDefinition(survey, definition, actor, transaction) {
  const current = await latestVersion(survey.survey_id, transaction);
  const nextNumber = (current?.version_number ?? 0) + 1;
  const version = await SurveyVersion.create({
    survey_id: survey.survey_id, version_number: nextNumber,
    definition, created_by: actor.user_id,
  }, { transaction });
  await formEvent(actor, "form_published", survey, transaction, {
    changes: fieldChanges({ version: current?.version_number }, { version: nextNumber }),
  });
  return version;
}

async function closeOpenRounds(surveyId, actor, transaction) {
  const rounds = await SurveyRound.findAll({
    where: { survey_id: surveyId, status: "open" }, transaction, lock: transaction.LOCK.UPDATE,
  });
  for (const round of rounds) {
    await round.update({ status: "closed", updated_at: new Date() }, { transaction });
    await roundEvent(actor, "round_status_changed", round, "open", transaction);
  }
}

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
        { model: SurveyVersion, as: "versions", attributes: ["version_id", "version_number", "definition"] },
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
      data: surveys.map((s) => {
        const sortedVersions = [...s.versions].sort((a, b) => b.version_number - a.version_number);
        const latestVer = sortedVersions[0];
        const versionById = Object.fromEntries(s.versions.map((v) => [v.version_id, v.version_number]));
        const collectionMode = latestVer?.definition?.settings?.collectionMode || "round_based";
        return {
          survey_id: s.survey_id,
          code: s.code,
          audience: s.audience,
          title: s.title,
          title_am: s.title_am,
          description: s.description,
          description_am: s.description_am,
          is_active: s.is_active,
          collection_mode: collectionMode,
          created_at: s.created_at,
          updated_at: s.updated_at,
          latest_version: latestVer ? latestVer.version_number : 0,
          rounds: s.rounds.map((r) => ({
            round_id: r.round_id,
            name: r.name,
            status: r.status,
            opens_at: r.opens_at,
            closes_at: r.closes_at,
            created_at: r.created_at,
            version_number: versionById[r.version_id] ?? null,
            responses: responsesBy[r.round_id] || 0,
            // Internal: how many of the active staff have answered
            ...(s.audience === "internal"
              ? { participants: participationBy[r.round_id] || 0, eligible_staff: activeStaff }
              : {}),
          })),
        };
      }),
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

    const round = await sequelize.transaction(async (transaction) => {
      const created = await SurveyRound.create({
        survey_id: survey.survey_id,
        version_id: version.version_id,
        name: req.body.name,
        opens_at: req.body.opens_at || null,
        closes_at: req.body.closes_at || null,
        status: "draft",
        created_by: req.user.user_id,
      }, { transaction });
      await roundEvent(req.user, "round_created", created, null, transaction);
      return created;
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

      const before = round.status;
      await round.update({ status: next, updated_at: new Date() }, { transaction });
      await roundEvent(req.user, "round_status_changed", round, before, transaction);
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

const individualResponseWhere = (where, sectors) => ({
  ...where,
  sector_node_id: { [Op.or]: sectors.map(
    (sector) => sector === null ? { [Op.is]: null } : { [Op.eq]: sector },
  ) },
});

const hiddenResponses = (res, page, limit, suppressed) => res.json({
  success: true,
  suppressed,
  min_group_size: MIN_RESPONSE_GROUP_SIZE,
  data: [],
  meta: { page, limit, total: 0, totalPages: 0 },
});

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

    const definition = reportingDefinition(round.version.definition);
    const results = computeResults(definition, responses, {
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
        round: {
          round_id: round.round_id,
          name: round.name,
          status: round.status,
          opens_at: round.opens_at,
          closes_at: round.closes_at,
          version_number: round.version?.version_number ?? null,
        },
        compare_round: compareRound ? { round_id: compareRound.round_id, name: compareRound.name } : null,
        scale: round.version.definition.scale,
        definition,
        // Lets the dashboard offer "break down by" and the written-answer tabs
        questions: {
          choice: allQuestions(definition)
            .filter((q) => q.type === "single_choice")
            .map((q) => ({ key: q.key, label: q.label })),
          text: allQuestions(definition)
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

    const question = allQuestions(reportingDefinition(round.version.definition)).find(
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

    const counts = await SurveyAnswer.findAll({
      where: answerWhere,
      attributes: [
        [sequelize.col("response.sector_node_id"), "sector_node_id"],
        [sequelize.fn("COUNT", sequelize.fn("DISTINCT", sequelize.col("response.response_id"))), "count"],
      ],
      include: [{ model: SurveyResponse, as: "response", where: responseWhere, attributes: [] }],
      group: [sequelize.col("response.sector_node_id")],
      raw: true,
    });
    const sectors = reportableSectors(counts);
    if (!sectors.length) return hiddenResponses(res, page, limit, counts.length > 0);

    const { rows, count } = await SurveyAnswer.findAndCountAll({
      where: answerWhere,
      attributes: ["value_text"],
      include: [
        {
          model: SurveyResponse,
          as: "response",
          where: individualResponseWhere(responseWhere, sectors),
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

    const safe = (s) => String(s).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-|-$/g, "");
    const format = String(req.query.format || "xlsx").toLowerCase();
    const definition = reportingDefinition(round.version.definition, true);

    if (format === "csv") {
      const csv = buildDynamicCsv({
        survey: round.survey,
        definition,
        responses,
        departmentNames,
      });
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${safe(round.survey.code)}-${safe(round.name)}.csv"`);
      res.setHeader("Cache-Control", "no-store");
      return res.send(csv);
    }

    if (format === "json") {
      const payload = buildDynamicJson({
        survey: round.survey,
        round,
        definition,
        responses,
        departmentNames,
      });
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${safe(round.survey.code)}-${safe(round.name)}.json"`);
      res.setHeader("Cache-Control", "no-store");
      return res.json(payload);
    }

    const workbook = await buildResultsWorkbook({
      survey: round.survey,
      round,
      definition,
      responses,
      departmentNames,
      departmentFilterName: departmentId ? departmentNames.get(departmentId)?.name || null : null,
    });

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

// GET /api/surveys/:surveyId/definition
const getSurveyDefinition = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const survey = await Survey.findByPk(req.params.surveyId);
    if (!survey) return notFound(res, "Survey not found.");

    const version = await latestVersion(survey.survey_id);
    return res.json({
      success: true,
      data: {
        survey_id: survey.survey_id,
        code: survey.code,
        audience: survey.audience,
        title: survey.title,
        title_am: survey.title_am,
        description: survey.description,
        description_am: survey.description_am,
        latest_version: version ? version.version_number : 0,
        definition: version ? version.definition : null,
      },
    });
  } catch (error) {
    console.error("getSurveyDefinition error:", error);
    return res.status(500).json({ success: false, message: "Could not load the survey definition." });
  }
};

// PUT /api/surveys/:surveyId/definition  { definition }
const updateSurveyDefinition = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const newVersion = await sequelize.transaction(async (transaction) => {
      const survey = await Survey.findByPk(req.params.surveyId, { transaction, lock: transaction.LOCK.UPDATE });
      return survey && publishDefinition(survey, req.body.definition, req.user, transaction);
    });
    if (!newVersion) return notFound(res, "Survey not found.");

    return res.status(201).json({
      success: true,
      data: {
        version_id: newVersion.version_id,
        version_number: newVersion.version_number,
        definition: newVersion.definition,
      },
      message: `Version ${newVersion.version_number} created.`,
    });
  } catch (error) {
    console.error("updateSurveyDefinition error:", error);
    return res.status(500).json({ success: false, message: "Could not save the survey definition." });
  }
};

// GET /api/surveys/data-sources/options?source=sectors|departments|complaint_categories&parentId=&search=
const getDataSourceOptions = async (req, res) => {
  try {
    const source = String(req.query.source || "");
    const parentId = req.query.parentId ? String(req.query.parentId) : null;
    const search = req.query.search ? String(req.query.search).trim() : "";

    if (source === "sectors" || source === "departments") {
      const where = { is_active: true };
      if (parentId && isUuid(parentId)) where.parent_id = parentId;
      else if (source === "sectors") where.parent_id = null;
      if (search) where.name = { [Op.iLike]: `%${search.replace(/[%_\\]/g, "\\$&")}%` };

      const nodes = await SectorNode.findAll({
        where,
        attributes: ["sector_node_id", "name", "name_am", "parent_id"],
        order: [["name", "ASC"]],
        limit: 200,
      });
      return res.json({
        success: true,
        data: nodes.map((n) => ({
          value: n.sector_node_id,
          label: { en: n.name, am: n.name_am || n.name },
          parentId: n.parent_id,
        })),
      });
    }

    if (source === "complaint_categories" && ComplaintCategory) {
      const where = {};
      if (search) where.name = { [Op.iLike]: `%${search.replace(/[%_\\]/g, "\\$&")}%` };
      const cats = await ComplaintCategory.findAll({
        where,
        attributes: ["category_id", "name", "name_am"],
        order: [["name", "ASC"]],
        limit: 200,
      });
      return res.json({
        success: true,
        data: cats.map((c) => ({
          value: c.category_id,
          label: { en: c.name, am: c.name_am || c.name },
        })),
      });
    }

    return res.status(400).json({ success: false, message: "Unsupported data source." });
  } catch (error) {
    console.error("getDataSourceOptions error:", error);
    return res.status(500).json({ success: false, message: "Could not load data source options." });
  }
};

const DEFAULT_DEFINITION = {
  schemaVersion: 2,
  scale: {
    min: 1,
    max: 5,
    satisfiedFrom: 4,
    labels: {
      1: { en: "Very dissatisfied", am: "በጣም አልረካሁም" },
      2: { en: "Dissatisfied", am: "አልረካሁም" },
      3: { en: "Neutral", am: "መካከለኛ" },
      4: { en: "Satisfied", am: "ረክቻለሁ" },
      5: { en: "Very satisfied", am: "በጣም ረክቻለሁ" },
    },
  },
  sections: [
    {
      key: "section_1",
      title: { en: "General Information", am: "አጠቃላይ መረጃ" },
      questions: [
        { key: "q_1", type: "short_text", required: false, label: { en: "Full name", am: "ሙሉ ስም" } },
      ],
    },
  ],
};

// POST /api/surveys
const createSurvey = async (req, res) => {
  try {
    const existing = await Survey.findOne({ where: { code: req.body.code } });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A form with this code already exists.",
        fields: { code: "A form with this code already exists." },
      });
    }

    const result = await sequelize.transaction(async (transaction) => {
      const survey = await Survey.create(
        {
          code: req.body.code,
          audience: req.body.audience,
          title: req.body.title,
          title_am: req.body.title_am || null,
          description: req.body.description || null,
          description_am: req.body.description_am || null,
          is_active: true,
        },
        { transaction },
      );
      await SurveyVersion.create(
        {
          survey_id: survey.survey_id,
          version_number: 1,
          definition: req.body.definition || DEFAULT_DEFINITION,
          created_by: req.user.user_id,
        },
        { transaction },
      );
      await formEvent(req.user, "form_created", survey, transaction, {
        changes: fieldChanges({}, { title: survey.title, audience: survey.audience, version: 1 }),
      });
      return survey;
    });

    return res.status(201).json({ success: true, data: result, message: "Form created." });
  } catch (error) {
    console.error("createSurvey error:", error);
    return res.status(500).json({ success: false, message: "Could not create the form." });
  }
};

// POST /api/surveys/:surveyId/duplicate
const duplicateSurvey = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const source = await Survey.findByPk(req.params.surveyId);
    if (!source) return notFound(res, "Survey not found.");

    const latest = await latestVersion(source.survey_id);
    const suffix = Math.random().toString(36).slice(2, 6);
    const newCode = `${source.code.slice(0, 48)}_copy_${suffix}`;

    const copy = await sequelize.transaction(async (transaction) => {
      const created = await Survey.create(
        {
          code: newCode,
          audience: source.audience,
          title: `${source.title} (Copy)`,
          title_am: source.title_am ? `${source.title_am} (ቅጂ)` : null,
          description: source.description,
          description_am: source.description_am,
          is_active: true,
        },
        { transaction },
      );
      await SurveyVersion.create(
        {
          survey_id: created.survey_id,
          version_number: 1,
          definition: latest ? latest.definition : DEFAULT_DEFINITION,
          created_by: req.user.user_id,
        },
        { transaction },
      );
      await formEvent(req.user, "form_created", created, transaction, {
        changes: fieldChanges({}, { title: created.title, audience: created.audience, version: 1 }),
      });
      return created;
    });

    return res.status(201).json({ success: true, data: copy, message: "Form duplicated." });
  } catch (error) {
    console.error("duplicateSurvey error:", error);
    return res.status(500).json({ success: false, message: "Could not duplicate the form." });
  }
};

// PATCH /api/surveys/:surveyId
const updateSurveyMetadata = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const survey = await sequelize.transaction(async (transaction) => {
      const form = await Survey.findByPk(req.params.surveyId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!form) return null;
      const snapshot = () => ({ title: form.title, title_am: form.title_am, audience: form.audience });
      const before = snapshot();
      const description = [form.description, form.description_am];
      await form.update({
        title: req.body.title ?? form.title,
        title_am: req.body.title_am !== undefined ? (req.body.title_am || null) : form.title_am,
        description: req.body.description !== undefined ? (req.body.description || null) : form.description,
        description_am: req.body.description_am !== undefined ? (req.body.description_am || null) : form.description_am,
        audience: req.body.audience ?? form.audience,
        updated_at: new Date(),
      }, { transaction });
      const changes = fieldChanges(before, snapshot());
      const descriptionChanged = description[0] !== form.description || description[1] !== form.description_am;
      if (changes.length || descriptionChanged) {
        await formEvent(req.user, "form_updated", form, transaction, { changes, description_changed: descriptionChanged });
      }
      return form;
    });
    if (!survey) return notFound(res, "Survey not found.");
    return res.json({ success: true, data: survey });
  } catch (error) {
    console.error("updateSurveyMetadata error:", error);
    return res.status(500).json({ success: false, message: "Could not update form settings." });
  }
};

// PATCH /api/surveys/:surveyId/archive
const toggleArchiveSurvey = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const result = await sequelize.transaction(async (transaction) => {
      const survey = await Survey.findByPk(req.params.surveyId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!survey) return null;

      const nextActive = typeof req.body?.is_active === "boolean" ? req.body.is_active : !survey.is_active;
      const before = survey.is_active;
      await survey.update({ is_active: nextActive, updated_at: new Date() }, { transaction });
      if (before !== nextActive) {
        await formEvent(req.user, "form_status_changed", survey, transaction, {
          changes: fieldChanges({ active: before }, { active: nextActive }),
        });
      }

      // Archiving closes any open collection rounds atomically; restoring never auto-reopens rounds
      if (!nextActive) {
        await closeOpenRounds(survey.survey_id, req.user, transaction);
      }
      return survey;
    });

    if (!result) return notFound(res, "Survey not found.");
    return res.json({ success: true, data: result });
  } catch (error) {
    console.error("toggleArchiveSurvey error:", error);
    return res.status(500).json({ success: false, message: "Could not update form status." });
  }
};

// POST /api/surveys/:surveyId/start-collecting  { roundId?, name?, opens_at?, closes_at? }
const startCollecting = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const result = await sequelize.transaction(async (transaction) => {
      const survey = await Survey.findByPk(req.params.surveyId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!survey) return { status: 404, body: { success: false, message: "Form not found." } };
      if (!survey.is_active) {
        return { status: 409, body: { success: false, code: "FORM_ARCHIVED", message: "Restore this archived form before accepting responses." } };
      }

      const version = await latestVersion(survey.survey_id, transaction);
      if (!version) {
        return { status: 409, body: { success: false, code: "NOT_PUBLISHED", message: "Publish a form definition before accepting responses." } };
      }

      const existingOpen = await SurveyRound.findOne({
        where: { survey_id: survey.survey_id, status: "open" },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (existingOpen) {
        return { status: 200, body: { success: true, data: existingOpen, message: "Already accepting responses." } };
      }

      if (req.body.roundId) {
        if (!isUuid(req.body.roundId)) return { status: 404, body: { success: false, message: "Round not found." } };
        const round = await SurveyRound.findOne({
          where: { round_id: req.body.roundId, survey_id: survey.survey_id },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!round) return { status: 404, body: { success: false, message: "Round not found." } };
        const before = round.status;
        await round.update({ status: "open", updated_at: new Date() }, { transaction });
        await roundEvent(req.user, "round_status_changed", round, before, transaction);
        return { status: 200, body: { success: true, data: round, message: `${round.name} is now open.` } };
      }

      const roundName =
        (req.body.name && String(req.body.name).trim()) ||
        `Collection ${new Date().toISOString().slice(0, 10)}`;
      const created = await SurveyRound.create(
        {
          survey_id: survey.survey_id,
          version_id: version.version_id,
          name: roundName,
          opens_at: req.body.opens_at || null,
          closes_at: req.body.closes_at || null,
          status: "open",
          created_by: req.user.user_id,
        },
        { transaction },
      );
      await roundEvent(req.user, "round_created", created, null, transaction);
      return { status: 201, body: { success: true, data: created, message: "Now accepting responses." } };
    });

    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error("startCollecting error:", error);
    return res.status(500).json({ success: false, message: "Could not start response collection." });
  }
};

// POST /api/surveys/:surveyId/stop-collecting
const stopCollecting = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const result = await sequelize.transaction(async (transaction) => {
      const survey = await Survey.findByPk(req.params.surveyId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!survey) return null;

      await closeOpenRounds(survey.survey_id, req.user, transaction);
      return survey;
    });

    if (!result) return notFound(res, "Form not found.");
    return res.json({ success: true, message: "Response collection stopped. All collected responses are preserved." });
  } catch (error) {
    console.error("stopCollecting error:", error);
    return res.status(500).json({ success: false, message: "Could not stop response collection." });
  }
};

// GET /api/surveys/:surveyId/versions
const listSurveyVersions = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId)) return notFound(res, "Survey not found.");
    const versions = await SurveyVersion.findAll({
      where: { survey_id: req.params.surveyId },
      include: [
        { model: User, as: "creator", attributes: ["user_id", "full_name", "email"] },
        { model: SurveyRound, as: "rounds", attributes: ["round_id", "name", "status"] },
      ],
      order: [["version_number", "DESC"]],
    });
    return res.json({
      success: true,
      data: versions.map((v) => ({
        version_id: v.version_id,
        version_number: v.version_number,
        created_at: v.created_at,
        creator: v.creator ? { full_name: v.creator.full_name, email: v.creator.email } : null,
        section_count: v.definition?.sections?.length ?? 0,
        field_count: (v.definition?.sections || []).reduce((s, sec) => s + (sec.questions?.length ?? 0), 0),
        rounds: v.rounds || [],
      })),
    });
  } catch (error) {
    console.error("listSurveyVersions error:", error);
    return res.status(500).json({ success: false, message: "Could not load version history." });
  }
};

// POST /api/surveys/:surveyId/versions/:versionId/restore
const restoreSurveyVersion = async (req, res) => {
  try {
    if (!isUuid(req.params.surveyId) || !isUuid(req.params.versionId)) {
      return notFound(res, "Version not found.");
    }
    const result = await sequelize.transaction(async (transaction) => {
      const survey = await Survey.findByPk(req.params.surveyId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!survey) return null;
      const target = await SurveyVersion.findOne({
        where: { version_id: req.params.versionId, survey_id: req.params.surveyId }, transaction,
      });
      if (!target) return null;
      const restored = await publishDefinition(survey, target.definition, req.user, transaction);
      return { restored, previous: target.version_number };
    });
    if (!result) return notFound(res, "Version not found.");
    const { restored, previous } = result;

    return res.status(201).json({
      success: true,
      data: {
        version_id: restored.version_id,
        version_number: restored.version_number,
        definition: restored.definition,
      },
      message: `Restored v${previous} as v${restored.version_number}.`,
    });
  } catch (error) {
    console.error("restoreSurveyVersion error:", error);
    return res.status(500).json({ success: false, message: "Could not restore version." });
  }
};

// GET /api/surveys/rounds/:roundId/submissions?page=1&limit=20&department=
const listRoundSubmissions = async (req, res) => {
  try {
    if (!isUuid(req.params.roundId)) return notFound(res, "Round not found.");
    const round = await loadRoundWithSurvey(req.params.roundId);
    if (!round) return notFound(res, "Round not found.");

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const where = { round_id: round.round_id };
    if (isUuid(req.query.department || "")) where.sector_node_id = req.query.department;

    const counts = await SurveyResponse.findAll({
      where,
      attributes: ["sector_node_id", [sequelize.fn("COUNT", sequelize.col("response_id")), "count"]],
      group: ["sector_node_id"],
      raw: true,
    });
    const sectors = reportableSectors(counts);
    if (!sectors.length) return hiddenResponses(res, page, limit, counts.length > 0);

    const visibleWhere = individualResponseWhere(where, sectors);
    const total = await SurveyResponse.count({ where: visibleWhere });
    const questionKeys = allQuestions(reportingDefinition(round.version.definition)).map((q) => q.key);

    const rows = await SurveyResponse.findAll({
      where: visibleWhere,
      attributes: ["response_id", "submitted_on", "channel", "sector_node_id"],
      include: [
        { model: SectorNode, as: "department", attributes: ["name", "name_am"] },
        {
          model: SurveyAnswer,
          as: "answers",
          attributes: ["question_key", "item_key", "value_number", "value_choice", "value_text"],
          where: { question_key: { [Op.in]: questionKeys } },
          required: false,
        },
      ],
      order: [["response_id", "ASC"]],
      limit,
      offset: (page - 1) * limit,
    });

    const isInternal = round.survey.audience === "internal";
    return res.json({
      success: true,
      suppressed: false,
      data: rows.map((r) => ({
        response_id: r.response_id,
        period: isInternal ? String(r.submitted_on).slice(0, 7) : r.submitted_on,
        channel: r.channel,
        department: r.department ? { name: r.department.name, name_am: r.department.name_am } : null,
        answers: r.answers,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("listRoundSubmissions error:", error);
    return res.status(500).json({ success: false, message: "Could not load submissions." });
  }
};

module.exports = {
  exportRoundResults,
  listSurveys,
  createSurvey,
  updateSurveyMetadata,
  duplicateSurvey,
  toggleArchiveSurvey,
  startCollecting,
  stopCollecting,
  listSurveyVersions,
  restoreSurveyVersion,
  createRound,
  updateRoundStatus,
  listQrCodes,
  createQrCode,
  updateQrCode,
  getRoundResults,
  getTextAnswers,
  listRoundSubmissions,
  getSurveyDefinition,
  updateSurveyDefinition,
  getDataSourceOptions,
};
