const express = require("express");
const router = express.Router();

const { authenticateToken, checkPermission, checkAnyPermission } = require("../../middlewares/authMiddleware");
const { requireCaptcha } = require("../../middlewares/captchaMiddleware");
const { publicSubmissionLimiter, trackingLimiter } = require("../../middlewares/rateLimiters");
const {
  validateCreateSurvey,
  validateUpdateSurvey,
  validateStartCollecting,
  validateCreateRound,
  validateRoundStatus,
  validateCreateQrCode,
  validateUpdateQrCode,
  validatePublicResponse,
  validateStaffResponse,
  validateUpdateDefinition,
} = require("../../validators/survey-validators/surveyValidator");
const {
  listPublicSurveys,
  getPublicSurvey,
  submitPublicResponse,
  getMySurveys,
  getStaffSurvey,
  submitStaffResponse,
} = require("../../controllers/survey-controllers/surveyResponseController");
const {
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
  exportRoundResults,
  getSurveyDefinition,
  updateSurveyDefinition,
  getDataSourceOptions,
} = require("../../controllers/survey-controllers/surveyAdminController");

const manage = [authenticateToken, checkPermission("survey", "manage")];
const viewResults = [authenticateToken, checkPermission("survey", "view_results")];

/* ---------- Public: external satisfaction survey (no login) ---------- */
// GET  /api/surveys/public — list open public forms
router.get("/public", trackingLimiter, listPublicSurveys);
// GET  /api/surveys/public/external_satisfaction?qr=CODE
router.get("/public/:code", trackingLimiter, getPublicSurvey);
// POST /api/surveys/public/external_satisfaction/responses  { round_id, answers, qr?, altcha }
router.post(
  "/public/:code/responses",
  publicSubmissionLimiter,
  requireCaptcha,
  validatePublicResponse,
  submitPublicResponse,
);

/* ---------- Staff: internal satisfaction survey ---------- */
router.get("/mine", authenticateToken, getMySurveys);
router.get("/rounds/:roundId/form", authenticateToken, getStaffSurvey);
router.post("/rounds/:roundId/responses", authenticateToken, validateStaffResponse, submitStaffResponse);

/* ---------- Dynamic Data Sources (allowlisted) ---------- */
router.get("/data-sources/options", getDataSourceOptions);

/* ---------- Management ---------- */
// Results-only users also need the list of surveys and rounds to pick one
router.get(
  "/",
  authenticateToken,
  checkAnyPermission([["survey", "manage"], ["survey", "view_results"]]),
  listSurveys,
);
router.post("/", ...manage, validateCreateSurvey, createSurvey);
router.patch("/:surveyId", ...manage, validateUpdateSurvey, updateSurveyMetadata);
router.post("/:surveyId/duplicate", ...manage, duplicateSurvey);
router.patch("/:surveyId/archive", ...manage, toggleArchiveSurvey);
router.post("/:surveyId/start-collecting", ...manage, validateStartCollecting, startCollecting);
router.post("/:surveyId/stop-collecting", ...manage, stopCollecting);
router.get("/:surveyId/versions", ...manage, listSurveyVersions);
router.post("/:surveyId/versions/:versionId/restore", ...manage, restoreSurveyVersion);
router.get("/:surveyId/definition", ...manage, getSurveyDefinition);
router.put("/:surveyId/definition", ...manage, validateUpdateDefinition, updateSurveyDefinition);
router.post("/:surveyId/rounds", ...manage, validateCreateRound, createRound);
router.patch("/rounds/:roundId/status", ...manage, validateRoundStatus, updateRoundStatus);
router.get("/:surveyId/qr-codes", ...manage, listQrCodes);
router.post("/:surveyId/qr-codes", ...manage, validateCreateQrCode, createQrCode);
router.patch("/qr-codes/:qrCodeId", ...manage, validateUpdateQrCode, updateQrCode);

/* ---------- Results ---------- */
router.get("/rounds/:roundId/results", ...viewResults, getRoundResults);
router.get("/rounds/:roundId/answers", ...viewResults, getTextAnswers);
router.get("/rounds/:roundId/submissions", ...viewResults, listRoundSubmissions);
router.get("/rounds/:roundId/export", ...viewResults, exportRoundResults);

module.exports = router;
