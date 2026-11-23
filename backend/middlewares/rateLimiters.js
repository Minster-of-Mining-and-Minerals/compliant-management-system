// Attempt limits for login, password reset and public (unauthenticated) endpoints.
// Staff often share one office IP address, so login is limited per IP + email
// and only failed attempts count; signed-in users skip the public-form limits.
const jwt = require("jsonwebtoken");
const { rateLimit, ipKeyGenerator, MINUTE, HOUR } = require("express-rate-limit");

const tooMany = (message) => (req, res) =>
  res.status(429).json({ success: false, code: "RATE_LIMITED", message });

const ipKey = (req) => ipKeyGenerator(req.ip || "");
const ipAndEmailKey = (req) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  return `${ipKey(req)}|${email}`;
};

const hasValidToken = (req) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token || !process.env.JWT_SECRET) return false;
  try {
    jwt.verify(token, process.env.JWT_SECRET);
    return true;
  } catch {
    return false;
  }
};

const base = { standardHeaders: "draft-8", legacyHeaders: false };

// Failed logins for one account from one address
const loginLimiter = rateLimit({
  ...base,
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: ipAndEmailKey,
  handler: tooMany("Too many failed login attempts. Please wait 15 minutes and try again."),
});

// Total login attempts from one address (stops password spraying across accounts)
const loginIpLimiter = rateLimit({
  ...base,
  windowMs: 15 * MINUTE,
  limit: 100,
  skipSuccessfulRequests: true,
  keyGenerator: ipKey,
  handler: tooMany("Too many login attempts from this network. Please try again later."),
});

const otpRequestLimiter = rateLimit({
  ...base,
  windowMs: HOUR,
  limit: 5,
  keyGenerator: ipAndEmailKey,
  handler: tooMany("Too many code requests. Please wait an hour and try again."),
});

const otpVerifyLimiter = rateLimit({
  ...base,
  windowMs: 15 * MINUTE,
  limit: 20,
  keyGenerator: ipKey,
  handler: tooMany("Too many attempts. Please wait 15 minutes and try again."),
});

const publicSubmissionLimiter = rateLimit({
  ...base,
  windowMs: HOUR,
  limit: 20,
  keyGenerator: ipKey,
  skip: hasValidToken,
  handler: tooMany("Too many submissions from this network. Please try again later."),
});

const uploadLimiter = rateLimit({
  ...base,
  windowMs: HOUR,
  limit: 30,
  keyGenerator: ipKey,
  skip: hasValidToken,
  handler: tooMany("Too many file uploads from this network. Please try again later."),
});

const trackingLimiter = rateLimit({
  ...base,
  windowMs: 15 * MINUTE,
  limit: 60,
  keyGenerator: ipKey,
  handler: tooMany("Too many tracking requests. Please wait a few minutes and try again."),
});

const captchaChallengeLimiter = rateLimit({
  ...base,
  windowMs: 15 * MINUTE,
  limit: 100,
  keyGenerator: ipKey,
  handler: tooMany("Too many requests. Please try again later."),
});

module.exports = {
  loginLimiter,
  loginIpLimiter,
  otpRequestLimiter,
  otpVerifyLimiter,
  publicSubmissionLimiter,
  uploadLimiter,
  trackingLimiter,
  captchaChallengeLimiter,
};
