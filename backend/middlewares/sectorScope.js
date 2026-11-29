"use strict";

/**
 * Who may change which sector, and who may appoint whom.
 *
 * Organization-wide admins (no sector, no department) may act on any sector.
 * Everyone else may only act on the sectors they manage: the ones they head,
 * or where they are a representative who can manage, plus everything under
 * those. Changing the shape of the hierarchy (parent) or who heads a sector
 * stays with organization-wide admins.
 *
 * Runs after authenticateToken and the permission check; the controllers still
 * validate the input itself.
 */

const { validate: isUuid } = require("uuid");
const { SectorRepresentative, User } = require("../models");
const { getUserAccessSectors } = require("../services/accessService");
const { getSectorSubtreeIds } = require("../services/sectorScopeService");

const isOrganizationAdmin = (user) => Boolean(user?.isGlobalAdmin && !user.department_id);

const forbid = (res, message) => res.status(403).json({ success: false, message });

const canManageSector = async (user, sectorId) => {
  if (isOrganizationAdmin(user)) return true;
  if (!sectorId) return false;
  const { isAdmin, accessSectorIds } = await getUserAccessSectors(user.user_id);
  return isAdmin || accessSectorIds.includes(sectorId);
};

const hasPermission = (user, key) => Boolean(user?.permissions?.includes(key));

/* ---------------- sectors ---------------- */

// POST /sector-nodes: a new node goes under parent_id, so the parent must be managed
const requireSectorCreateScope = async (req, res, next) => {
  try {
    if (isOrganizationAdmin(req.user)) return next();
    const parentId = req.body?.parent_id;
    if (!parentId || !(await canManageSector(req.user, parentId))) {
      return forbid(res, "You can only add departments under a sector you manage.");
    }
    next();
  } catch (error) {
    next(error);
  }
};

// PUT / PATCH / DELETE /sector-nodes/:id
const requireSectorChangeScope = async (req, res, next) => {
  try {
    if (isOrganizationAdmin(req.user)) return next();
    if (req.body && ("parent_id" in req.body || "head_id" in req.body)) {
      return forbid(res, "Only an organization-wide administrator can move a sector or change its head.");
    }
    if (!(await canManageSector(req.user, req.params.id))) {
      return forbid(res, "You can only change sectors you manage.");
    }
    next();
  } catch (error) {
    next(error);
  }
};

/* ---------------- representatives ---------------- */

// POST /sector-representatives
const requireRepresentativeAssignScope = async (req, res, next) => {
  try {
    const { sector_node_id: sectorId, user_id: userId, can_manage: canManage } = req.body || {};
    if (!isUuid(String(sectorId)) || !isUuid(String(userId))) return next(); // controller answers 400

    if (canManage && !hasPermission(req.user, "sector_representative:delegate")) {
      return forbid(res, "Access denied: Required permission sector_representative:delegate");
    }
    if (isOrganizationAdmin(req.user)) return next();

    if (!(await canManageSector(req.user, sectorId))) {
      return forbid(res, "You can only appoint representatives in a sector you manage.");
    }
    if (userId === req.user.user_id) {
      return forbid(res, "You cannot appoint yourself.");
    }
    const appointee = await User.findByPk(userId, { attributes: ["sector_node_id", "department_id"] });
    const subtree = await getSectorSubtreeIds(sectorId);
    const inSector = appointee && [appointee.sector_node_id, appointee.department_id]
      .some((id) => id && subtree.includes(id));
    if (!inSector) {
      return forbid(res, "Only staff who belong to this sector can be appointed.");
    }
    next();
  } catch (error) {
    next(error);
  }
};

// PUT / DELETE /sector-representatives/:id
const requireRepresentativeChangeScope = async (req, res, next) => {
  try {
    if (!isUuid(String(req.params.id))) return next(); // controller answers 400
    const representative = await SectorRepresentative.findByPk(req.params.id, {
      attributes: ["representative_id", "sector_node_id", "user_id", "can_manage"],
    });
    if (!representative) return next(); // controller answers 404

    const canManage = req.body?.can_manage;
    if (canManage === true && !representative.can_manage
      && !hasPermission(req.user, "sector_representative:delegate")) {
      return forbid(res, "Access denied: Required permission sector_representative:delegate");
    }
    if (canManage === false && representative.can_manage
      && !hasPermission(req.user, "sector_representative:relegate")) {
      return forbid(res, "Access denied: Required permission sector_representative:relegate");
    }
    if (isOrganizationAdmin(req.user)) return next();

    if (!(await canManageSector(req.user, representative.sector_node_id))) {
      return forbid(res, "You can only change representatives of a sector you manage.");
    }
    if (representative.user_id === req.user.user_id) {
      return forbid(res, "You cannot change your own appointment.");
    }
    next();
  } catch (error) {
    next(error);
  }
};

// GET /sector-representatives/user/:user_id and /check-authority/:sector_id/:user_id
const requireSelfOrRepresentativeRead = (req, res, next) => {
  if (req.params.user_id === req.user?.user_id) return next();
  if (hasPermission(req.user, "sector_representative:read")) return next();
  return forbid(res, "Access denied: Required permission sector_representative:read");
};

module.exports = {
  isOrganizationAdmin,
  canManageSector,
  requireSectorCreateScope,
  requireSectorChangeScope,
  requireRepresentativeAssignScope,
  requireRepresentativeChangeScope,
  requireSelfOrRepresentativeRead,
};
