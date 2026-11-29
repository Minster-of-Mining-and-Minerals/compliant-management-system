const { User, Role, RolePermission, Permission } = require("../models");

/**
 * Load permission keys (resource:action) and role names for a user.
 */
const loadUserAuthContext = async (userId) => {
  const user = await User.findByPk(userId, {
    attributes: { exclude: ["password"] },
    include: [
      {
        model: Role,
        as: "roles",
        where: { is_active: true },
        required: false,
        through: { attributes: [], where: { is_active: true } },
        include: [
          {
            model: RolePermission,
            as: "rolePermissions",
            where: { is_active: true },
            required: false,
            include: [
              {
                model: Permission,
                as: "permission",
                where: { is_active: true },
                attributes: ["permission_id", "resource", "action"],
              },
            ],
          },
        ],
      },
    ],
  });

  if (!user) {
    return { permissions: [], permissionRecords: [], roles: [], isGlobalAdmin: false };
  }

  const permissionRecords = new Map();
  const roles = new Set();
  const isGlobalAdmin = !user.sector_node_id;
  const hasOrganizationAccess = isGlobalAdmin && !user.department_id;

  for (const role of user.roles || []) {
    roles.add(role.name);
    for (const rp of role.rolePermissions || []) {
      const permission = rp.permission;
      if (permission && (hasOrganizationAccess || permission.resource !== "audit_log")) {
        permissionRecords.set(`${permission.resource}:${permission.action}`, permission);
      }
    }
  }

  return {
    permissions: [...permissionRecords.keys()],
    permissionRecords: [...permissionRecords.values()],
    roles: [...roles],
    isGlobalAdmin,
  };
};

const hasPermission = (permissions, resource, action) =>
  permissions.includes(`${resource}:${action}`);

const hasAnyPermission = (permissions, pairs) =>
  pairs.some(([resource, action]) => hasPermission(permissions, resource, action));

module.exports = {
  loadUserAuthContext,
  hasPermission,
  hasAnyPermission,
};
