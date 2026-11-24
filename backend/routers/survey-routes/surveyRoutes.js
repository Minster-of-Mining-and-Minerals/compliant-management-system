const express = require("express");
const router = express.Router();

const { authenticateToken, checkPermission, checkAnyPermission } = require("../../middlewares/authMiddleware");
const { requireCaptcha } = require("../../middlewares/captchaMiddleware");
const { publicSubmissionLimiter, trackingLimiter } = require("../../middlewares/rateLimiters");
const {
  validateCreateRound,
  validateRoundStatus,
  validateCreateQrCode,
  validateUpdateQrCode,
  validatePublicResponse,
  validateStaffResponse,
} = require("../../validators/survey-validators/surveyValidator");
const {
  getPublicSurvey,
  submitPublicResponse,
  getMySurveys,
  getStaffSurvey,
  submitStaffResponse,
} = require("../../controllers/survey-controllers/surveyResponseController");
const {
  listSurveys,
  createRound,
  updateRoundStatus,
  listQrCodes,
  createQrCode,
  updateQrCode,
  getRoundResults,
  getTextAnswers,
  exportRoundResults,
} = require("../../controllers/survey-controllers/surveyAdminController");

const manage = [authenticateToken, checkPermission("survey", "manage")];
const viewResults = [authenticateToken, checkPermission("survey", "view_results")];

/* ---------- Public: external satisfaction survey (no login) ---------- */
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

/* ---------- Management ---------- */
// Results-only users also need the list of surveys and rounds to pick one
router.get(
  "/",
  authenticateToken,
  checkAnyPermission([["survey", "manage"], ["survey", "view_results"]]),
  listSurveys,
);
router.post("/:surveyId/rounds", ...manage, validateCreateRound, createRound);
router.patch("/rounds/:roundId/status", ...manage, validateRoundStatus, updateRoundStatus);
router.get("/:surveyId/qr-codes", ...manage, listQrCodes);
router.post("/:surveyId/qr-codes", ...manage, validateCreateQrCode, createQrCode);
router.patch("/qr-codes/:qrCodeId", ...manage, validateUpdateQrCode, updateQrCode);

/* ---------- Results ---------- */
router.get("/rounds/:roundId/results", ...viewResults, getRoundResults);
router.get("/rounds/:roundId/answers", ...viewResults, getTextAnswers);
router.get("/rounds/:roundId/export", ...viewResults, exportRoundResults);

module.exports = router;
