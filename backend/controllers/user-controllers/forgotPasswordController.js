const crypto = require("crypto");
const bcrypt = require("bcrypt");
const { User } = require("../../models");
const { sendEmail } = require("../../utils/sendEmail");
const { Op } = require("sequelize");

// A code is cancelled after this many wrong guesses, so it cannot be brute-forced
// within its 10-minute lifetime (the route rate limits are a second layer).
const MAX_OTP_ATTEMPTS = 5;
const otpFailures = new Map(); // email -> wrong guesses for the current code

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const findUserWithValidOtp = async (email, otp, extraWhere = {}) => {
  const key = normalizeEmail(email);
  const user = await User.scope("withSecrets").findOne({
    where: { email, otp_expiry: { [Op.gt]: new Date() }, ...extraWhere },
  });
  if (!user || !user.otp) return null;

  const given = Buffer.from(String(otp));
  const expected = Buffer.from(String(user.otp));
  const matches =
    given.length === expected.length && crypto.timingSafeEqual(given, expected);

  if (matches) return user;

  const failures = (otpFailures.get(key) || 0) + 1;
  if (failures >= MAX_OTP_ATTEMPTS) {
    otpFailures.delete(key);
    await user.update({ otp: null, otp_expiry: null });
  } else {
    otpFailures.set(key, failures);
  }
  return null;
};

/**
 * Request OTP for password reset
 */
const requestOTP = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }

    const user = await User.findOne({ where: { email, is_active: true } });

    if (!user) {
      // For security reasons, don't reveal if user exists or not
      return res.status(200).json({
        success: true,
        message: "If an account with that email exists, an OTP has been sent."
      });
    }

    // Generate 6-digit OTP with a cryptographically secure generator
    const otp = crypto.randomInt(100000, 1000000).toString();
    otpFailures.delete(normalizeEmail(email));
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry

    await user.update({
      otp,
      otp_expiry: otpExpiry,
    });

    // Send email
    const subject = `Password Reset Code - ${process.env.APP_NAME || "Complaint Management System"}`;
    const text = `Your OTP for password reset is: ${otp}. It will expire in 10 minutes.`;

    await sendEmail(email, subject, text);

    return res.status(200).json({
      success: true,
      message: "If an account with that email exists, an OTP has been sent.",
    });
  } catch (error) {
    console.error("Request OTP error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * Verify OTP
 */
const verifyOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ success: false, message: "Email and OTP are required" });
    }

    const user = await findUserWithValidOtp(email, otp);

    if (!user) {
      return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
    }

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully",
    });
  } catch (error) {
    console.error("Verify OTP error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * Reset Password
 */
const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ success: false, message: "Email, OTP, and new password are required" });
    }

    if (String(newPassword).length < 8) {
      return res.status(400).json({ success: false, message: "Password must be at least 8 characters" });
    }

    const user = await findUserWithValidOtp(email, otp, { is_first_logged_in: false });

    if (!user) {
      return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    const [updated] = await User.update({
      password: hashedPassword,
      otp: null,
      otp_expiry: null,
      password_changed_at: new Date(),
      session_version: user.session_version + 1,
    }, {
      where: {
        user_id: user.user_id,
        session_version: user.session_version,
        otp: user.otp,
        otp_expiry: { [Op.gt]: new Date() },
        is_active: true,
        is_first_logged_in: false,
      },
    });
    if (!updated) {
      return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
    }
    otpFailures.delete(normalizeEmail(email));

    return res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

module.exports = {
  requestOTP,
  verifyOTP,
  resetPassword,
};
