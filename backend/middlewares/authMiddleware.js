const jwt = require("jsonwebtoken");
const { randomUUID } = require("node:crypto");
const db = require("../models");
const { loadUserAuthContext } = require("../services/permissionService");

const verifyAccessToken = (allowPasswordChange) => async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1]; // Bearer <token>

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Access token required",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await db.User.findByPk(decoded.user_id, {
      attributes: { exclude: ["password"] },
    });

    if (!user || !user.is_active) {
      return res.status(403).json({
        success: false,
        message: "User not found or inactive",
      });
    }

    if ((decoded.session_version ?? 0) !== user.session_version) {
      return res.status(401).json({ success: false, message: "Session expired. Please sign in again." });
    }

    if (user.is_first_logged_in && !allowPasswordChange) {
      return res.status(403).json({ success: false, message: "Change your temporary password to continue." });
    }

    const authContext = await loadUserAuthContext(user.user_id);

    req.user = {
      user_id: user.user_id,
      email: user.email,
      full_name: user.full_name,
      permissions: authContext.permissions,
      permissionRecords: authContext.permissionRecords,
      roles: authContext.roles,
      isGlobalAdmin: authContext.isGlobalAdmin,
      sector_node_id: user.sector_node_id,
      department_id: user.department_id,
      sessionVersion: user.session_version,
      requestId: randomUUID(),
    };

    next();
  } catch (error) {
    console.error("Auth middleware error:", error);
    return res.status(403).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

const authenticateToken = verifyAccessToken(false);
const authenticatePasswordChangeToken = verifyAccessToken(true);

const requireGlobalAdmin = (req, res, next) => {
  if (!req.user?.isGlobalAdmin || req.user.department_id) {
    return res.status(403).json({ success: false, message: "Organization-wide access is required." });
  }
  next();
};

// Permission middleware
const checkPermission = (resource, action) => {
  return (req, res, next) => {
    const requiredPermission = `${resource}:${action}`;

    if (!req.user || !req.user.permissions) {
      return res.status(403).json({
        success: false,
        message: "Access denied: No permissions found",
      });
    }

    if (!req.user.permissions.includes(requiredPermission)) {
      return res.status(403).json({
        success: false,
        message: `Access denied: Required permission ${requiredPermission}`,
      });
    }

    next();
  };
};

const checkAnyPermission = (permissionPairs) => {
  return (req, res, next) => {
    if (!req.user?.permissions?.length) {
      return res.status(403).json({
        success: false,
        message: "Access denied: No permissions found",
      });
    }

    const allowed = permissionPairs.some(([resource, action]) =>
      req.user.permissions.includes(`${resource}:${action}`),
    );

    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Insufficient permissions",
      });
    }

    next();
  };
};

// Role checking middleware
const requireRole = (roleName) => {
  return (req, res, next) => {
    if (!req.user || !req.user.roles) {
      return res.status(403).json({
        success: false,
        message: "Access denied: No roles found",
      });
    }

    if (!req.user.roles.includes(roleName)) {
      return res.status(403).json({
        success: false,
        message: `Access denied: Required role ${roleName}`,
      });
    }

    next();
  };
};

// Check if user has any of the specified roles
const requireAnyRole = (roleNames) => {
  return (req, res, next) => {
    if (!req.user || !req.user.roles) {
      return res.status(403).json({
        success: false,
        message: "Access denied: No roles found",
      });
    }

    const hasRole = roleNames.some((roleName) =>
      req.user.roles.includes(roleName)
    );

    if (!hasRole) {
      return res.status(403).json({
        success: false,
        message: `Access denied: Required one of roles: ${roleNames.join(
          ", "
        )}`,
      });
    }

    next();
  };
};

module.exports = {
  authenticateToken,
  authenticatePasswordChangeToken,
  requireGlobalAdmin,
  checkPermission,
  checkAnyPermission,
  requireRole,
  requireAnyRole,
};
