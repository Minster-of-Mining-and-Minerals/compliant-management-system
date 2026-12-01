// Self-hosted CAPTCHA (ALTCHA proof-of-work) for public, unauthenticated forms.
// No third-party service: challenges are created and verified on this server.
const crypto = require("crypto");
const {
  createChallenge,
  verifySolution,
  randomInt,
  CappedMap,
} = require("altcha-lib");
const { deriveKey } = require("altcha-lib/algorithms/pbkdf2");

const ALGORITHM = "PBKDF2/SHA-256";
// Tuned so a low-end phone solves it in roughly 1–2 seconds.
const COST = 1000;
const COUNTER_MIN = 2000;
const COUNTER_MAX = 4000;
const CHALLENGE_TTL_MS = 10 * 60 * 1000;

/**
 * CAPTCHA_ENABLED=false turns the check off. Only meant for a server reached
 * over plain HTTP (e.g. an internal IP): the browser widget needs HTTPS (or
 * localhost) and cannot work there. The rate limits still protect the forms.
 * Anything else, or unset, keeps it on. Read on every call so it can be tested.
 */
const isCaptchaEnabled = () => String(process.env.CAPTCHA_ENABLED ?? "true").trim().toLowerCase() !== "false";

if (!isCaptchaEnabled()) {
  console.warn(
    "[captcha] CAPTCHA is OFF (CAPTCHA_ENABLED=false). Public forms rely on rate limits only. " +
      "Turn it back on as soon as the site is served over HTTPS.",
  );
}

// GET /api/captcha/config: lets the page know whether to show the check
const getCaptchaConfig = (req, res) => {
  res.set("Cache-Control", "no-store").json({ enabled: isCaptchaEnabled() });
};

const resolveSecret = () => {
  const configured = process.env.ALTCHA_HMAC_KEY;
  if (configured && configured.length >= 32 && !configured.includes("CHANGE_ME")) {
    return configured;
  }

  // Fallback keeps the forms working, but challenges stop being valid after a
  // restart, so production should always set ALTCHA_HMAC_KEY.
  console.warn(
    "[captcha] ALTCHA_HMAC_KEY is missing or shorter than 32 characters; using a temporary random key.",
  );
  return crypto.randomBytes(32).toString("hex");
};

const HMAC_SECRET = resolveSecret();
const HMAC_KEY_SECRET = crypto
  .createHmac("sha256", HMAC_SECRET)
  .update("altcha-key-signature")
  .digest("hex");

// Each solved challenge may be used once. Entries outlive the challenge TTL
// because the cap (not time) evicts them; expired challenges fail anyway.
const usedChallenges = new CappedMap({ maxSize: 50_000 });

const decodePayload = (raw) => {
  if (!raw || typeof raw !== "string" || raw.length > 10_000) return null;
  try {
    return JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  } catch {
    return null;
  }
};

const getCaptchaChallenge = async (req, res, next) => {
  try {
    const challenge = await createChallenge({
      algorithm: ALGORITHM,
      cost: COST,
      counter: randomInt(COUNTER_MIN, COUNTER_MAX),
      deriveKey,
      expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
      hmacSignatureSecret: HMAC_SECRET,
      hmacKeySignatureSecret: HMAC_KEY_SECRET,
    });
    res.set("Cache-Control", "no-store").json(challenge);
  } catch (err) {
    next(err);
  }
};

const reject = (res) =>
  res.status(400).json({
    success: false,
    code: "CAPTCHA_FAILED",
    message: "Verification failed. Please complete the 'I am not a robot' check and try again.",
  });

// Expects the widget payload in req.body.altcha; removes it before validation
// so request validators never see an unexpected field.
const requireCaptcha = async (req, res, next) => {
  const raw = req.body?.altcha;
  if (req.body && typeof req.body === "object") delete req.body.altcha;

  if (!isCaptchaEnabled()) return next();

  const payload = decodePayload(raw);
  if (!payload?.challenge || !payload?.solution) return reject(res);

  try {
    const result = await verifySolution({
      challenge: payload.challenge,
      solution: payload.solution,
      deriveKey,
      hmacSignatureSecret: HMAC_SECRET,
      hmacKeySignatureSecret: HMAC_KEY_SECRET,
    });
    if (!result?.verified) return reject(res);

    const challengeId = payload.challenge?.parameters?.nonce;
    if (!challengeId || !usedChallenges.setIfAbsent(challengeId, true)) {
      return reject(res);
    }

    next();
  } catch (err) {
    console.warn("[captcha] verification error:", err.message);
    return reject(res);
  }
};

module.exports = { getCaptchaChallenge, getCaptchaConfig, requireCaptcha, isCaptchaEnabled };
