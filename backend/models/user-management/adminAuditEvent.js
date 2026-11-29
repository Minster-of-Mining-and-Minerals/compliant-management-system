"use strict";

module.exports = (sequelize, DataTypes) =>
  sequelize.define("AdminAuditEvent", {
    event_id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    actor_id: { type: DataTypes.UUID, allowNull: false },
    actor_name: { type: DataTypes.STRING, allowNull: false },
    actor_roles: DataTypes.JSONB,
    actor_department_id: DataTypes.UUID,
    actor_department_name: DataTypes.STRING,
    action: { type: DataTypes.STRING, allowNull: false },
    target_type: { type: DataTypes.STRING, allowNull: false },
    target_id: { type: DataTypes.UUID, allowNull: false },
    target_name: { type: DataTypes.STRING, allowNull: false },
    status: { type: DataTypes.STRING(12), allowNull: false, defaultValue: "success" },
    source: DataTypes.STRING(24),
    request_id: DataTypes.UUID,
    details: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, { tableName: "admin_audit_events", timestamps: false });
