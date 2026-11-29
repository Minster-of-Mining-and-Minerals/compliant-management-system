const { getSectorSubtreeIds } = require("./sectorScopeService");

async function canManageUser(actor, user) {
  const actorNode = actor.department_id || actor.sector_node_id;
  if (!actorNode) return true;
  const scope = await getSectorSubtreeIds(actorNode);
  const withinSector = !user.sector_node_id ||
    user.sector_node_id === actor.sector_node_id ||
    scope.includes(user.sector_node_id);
  return withinSector && scope.includes(user.department_id || user.sector_node_id);
}

function canAssignUserRoles(actor) {
  return actor.isGlobalAdmin && !actor.department_id && actor.permissions.includes("users:assign_role");
}

module.exports = { canManageUser, canAssignUserRoles };
