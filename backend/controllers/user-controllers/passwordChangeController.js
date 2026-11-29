const bcrypt = require("bcrypt");
const { User } = require("../../models");
const { recordUserEvent } = require("../../services/adminAuditService");

exports.changePassword = async (req, res) => {
  const t = await User.sequelize.transaction();
  try {
    const userId = req.user.user_id;
    const { current_password, new_password, confirm_password, confirm_change } =
      req.body;

    const user = await User.scope("withSecrets").findOne({
      where: { user_id: userId, is_active: true },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!user) {
      await t.rollback();
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    if (req.user.sessionVersion !== user.session_version) {
      await t.rollback();
      return res.status(401).json({ success: false, message: "Session expired. Please sign in again." });
    }

    // First login: set new password without verifying current (no email is sent)
    if (!user.is_first_logged_in) {
      if (!current_password) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Current password is required. (If you think this is your first login, please click 'Logout' at the top left, log back in, and try again!)",
        });
      }

      const isMatch = await bcrypt.compare(current_password, user.password);
      if (!isMatch) {
        await t.rollback();
        return res
          .status(400)
          .json({ success: false, message: "Incorrect current password" });
      }
    }

    if (typeof new_password !== "string" || new_password.length < 8 || Buffer.byteLength(new_password) > 72) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "New password must be at least 8 characters and at most 72 bytes.",
      });
    }
    // Require explicit confirmation
    if (confirm_change !== true) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message:
          "Password change not confirmed. Please confirm before proceeding.",
      });
    }

    if (new_password !== confirm_password) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "New password and confirm password do not match",
      });
    }

    if (await bcrypt.compare(new_password, user.password)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "New password cannot be same as old password",
      });
    }

    const hashedPassword = await bcrypt.hash(new_password, 10);
    await user.update(
      {
        password: hashedPassword,
        password_changed_at: new Date(),
        is_first_logged_in: false,
        session_version: user.session_version + 1,
        updated_at: new Date(),
      },
      { transaction: t }
    );

    await recordUserEvent(req.user, "password_changed", user, t);
    await t.commit();
    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    console.error("Change password error:", error);
    return res.status(500).json({
      success: false,
      message: "Error changing password",
      error: error.message,
    });
  }
};
