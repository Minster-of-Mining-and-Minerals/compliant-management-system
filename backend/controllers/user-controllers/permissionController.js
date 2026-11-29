const { Permission } = require("../../models");
const { validate: isUuid } = require("uuid");
const { recordAdminEvent } = require("../../services/adminAuditService");

// ====== Get all permissions ======
const getPermissions = async (req, res) => {
  try {
    const permissions = await Permission.findAll({
      order: [["resource", "ASC"]],
      // order: [["created_at", "DESC"]],
    });

    res.status(200).json({
      success: true,
      message: "Permissions fetched successfully.",
      data: permissions,
    });
  } catch (error) {
    console.error("Error fetching permissions:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

const setPermissionStatus = (status) => async (req, res) => {
  try {
    const { permission_id } = req.params;
    if (!isUuid(permission_id)) {
      return res.status(400).json({ success: false, message: "Invalid permission ID." });
    }
    const permission = await Permission.sequelize.transaction(async (transaction) => {
      const permission = await Permission.findByPk(permission_id, {
        transaction, lock: transaction.LOCK.UPDATE,
      });
      if (!permission) return null;
      const isActive = status ?? !permission.is_active;
      if (permission.is_active !== isActive) {
        await permission.update({ is_active: isActive }, { transaction });
        await recordAdminEvent(req.user, isActive ? "permission_activated" : "permission_deactivated", {
          type: "permission", id: permission_id, name: `${permission.resource}:${permission.action}`,
        }, transaction, { changes: [{ field: "active", before: !isActive, after: isActive }] });
      }
      return permission;
    });
    if (!permission) {
      return res.status(404).json({ success: false, message: "Permission not found." });
    }
    return res.json({
      success: true,
      message: `Permission ${
        permission.is_active ? "activated" : "deactivated"
      } successfully.`,
      data: permission,
    });
  } catch (error) {
    console.error("Error updating permission:", error);
    return res.status(500).json({ success: false, message: "Error updating permission." });
  }
};

module.exports = {
  getPermissions,
  activatePermission: setPermissionStatus(true),
  deactivatePermission: setPermissionStatus(false),
  togglePermission: setPermissionStatus(),
};
