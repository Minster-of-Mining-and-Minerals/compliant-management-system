const { User, Role, UserRoles, sequelize } = require("../../models");
const { validate: isUuid } = require("uuid");
const { recordUserEvent } = require("../../services/adminAuditService");

const assignRolesToUser = async (req, res) => {
  try {
    const { user_id, role_ids } = req.body;
    if (!isUuid(user_id) || !Array.isArray(role_ids) || !role_ids.length || !role_ids.every(isUuid)) {
      return res.status(400).json({ message: "A valid user ID and role IDs are required." });
    }
    const result = await sequelize.transaction(async (transaction) => {
      const user = await User.findByPk(user_id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!user) return { status: 404, message: "User not found." };
      const roles = await Role.findAll({
        where: { role_id: [...new Set(role_ids)], is_active: true },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (roles.length !== new Set(role_ids).size) {
        return { status: 400, message: "Some of the provided role IDs are invalid." };
      }
      const current = await UserRoles.findAll({ where: { user_id, is_active: true }, transaction });
      const currentIds = new Set(current.map((assignment) => assignment.role_id));
      const added = roles.filter((role) => !currentIds.has(role.role_id));
      if (added.length) {
        await UserRoles.bulkCreate(added.map((role) => ({
          user_id, role_id: role.role_id, assigned_by: req.user.user_id,
        })), { transaction });
        await recordUserEvent(req.user, "user_roles_changed", user, transaction, { added: added.map((role) => role.name) });
      }
      const data = await User.findByPk(user_id, {
        include: {
          model: Role,
          as: "roles",
          through: { attributes: ["assigned_at", "assigned_by", "is_active"], where: { is_active: true } },
        },
        transaction,
      });
      return { status: 200, message: "Roles assigned successfully.", data };
    });
    const { status, ...body } = result;
    return res.status(status).json(body);
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal server error.",
      error: error.message,
    });
  }
};

const removeRoleFromUser = async (req, res) => {
  try {
    const { user_id, role_id } = req.body;

    if (!isUuid(user_id) || !isUuid(role_id)) {
      return res.status(400).json({ message: "A valid user ID and role ID are required." });
    }
    const removed = await sequelize.transaction(async (transaction) => {
      const user = await User.findByPk(user_id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!user) return false;
      const [count] = await UserRoles.update({ is_active: false }, {
        where: { user_id, role_id, is_active: true }, transaction,
      });
      if (!count) return false;
      const role = await Role.findByPk(role_id, { transaction });
      await recordUserEvent(req.user, "user_roles_changed", user, transaction, { removed: [role?.name ?? role_id] });
      return true;
    });
    return removed
      ? res.json({ message: "Role removed from user successfully." })
      : res.status(404).json({ message: "Role not assigned to user." });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ message: "Internal server error.", error: error.message });
  }
};

module.exports = {
  assignRolesToUser,
  removeRoleFromUser,
};
