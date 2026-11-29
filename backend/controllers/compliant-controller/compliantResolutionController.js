"use strict";
const {
  ComplaintResolution,
  Complaint,
  User,
  ResolutionAttachment,
  ComplaintHistory,
  ComplaintSectorAssignment,
  sequelize,
} = require("../../models");
const { v4: uuidv4, validate: isUuid } = require("uuid");
const NotificationService = require("../../services/notificationService");
const { mayClaimAttachments } = require("../../services/attachmentAccess");
const {
  canResolve,
  canViewComplaint,
} = require("../../services/complaintWorkflowService");

// ------------------------------------------------------
//  RESOLVE COMPLAINT
// ------------------------------------------------------

const resolveComplaint = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { complaint_id, reason, attachment_ids = [] } = req.body;
    const resolved_by = req.user.user_id;

    // 1. Validate complaint exists
    const complaint = await Complaint.findByPk(complaint_id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!complaint || complaint.deleted_at) {
      await t.rollback();
      return res.status(404).json({ message: "Complaint not found." });
    }

    const resolveCheck = canResolve(
      complaint,
      resolved_by,
      req.user.isGlobalAdmin,
    );
    if (!resolveCheck.allowed) {
      await t.rollback();
      return res.status(409).json({ message: resolveCheck.reason });
    }

    if (!(await mayClaimAttachments(attachment_ids, { userId: resolved_by, transaction: t }))) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "One or more attachments are unavailable. Upload them again." });
    }

    // A reopened case keeps its previous resolution and records a new attempt.
    const resolution_id = uuidv4();
    await ComplaintResolution.create(
      {
        resolution_id,
        complaint_id,
        reason,
        resolved_by,
        resolved_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    );

    // 6. Update complaint status
    await complaint.update(
      { status: "resolved", updated_at: new Date() },
      { transaction: t },
    );

    // 7. Attach attachments
    for (const attachment_id of attachment_ids || []) {
      await ResolutionAttachment.create(
        {
          resolution_attachment_id: uuidv4(),
          resolution_id,
          attachment_id,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t },
      );
    }

    // 8. Create complaint history
    await ComplaintHistory.create(
      {
        history_id: uuidv4(),
        complaint_id,
        user_id: resolved_by,
        action: "resolved",
        status_at_time: "resolved",
        notes: "Complaint resolved by user and status changed to Resolved",
        created_at: new Date(),
      },
      { transaction: t },
    );

    // Trigger Notification
    await NotificationService.notifyComplaintResolution(complaint, t);

    const resolutionWithDetails = await ComplaintResolution.findOne({
      where: { resolution_id },
      transaction: t,
      include: [
        { model: Complaint, as: "complaint" },
        { model: User, as: "resolver", attributes: ["user_id", "full_name", "email", "phone_number"] },
        { model: ResolutionAttachment, as: "attachments" },
      ],
    });

    await t.commit();

    return res.status(201).json({
      success: true,
      message: "Complaint resolved successfully",
      data: resolutionWithDetails,
    });
  } catch (error) {
    // Rollback only if transaction is still active
    if (!t.finished) {
      await t.rollback();
    }
    console.error("RESOLVE COMPLAINT ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

const latestFirst = [["resolved_at", "DESC NULLS LAST"], ["created_at", "DESC"], ["resolution_id", "DESC"]];

const canReadResolution = async (complaintId, requester, transaction) => {
  const complaint = await Complaint.findOne({
    where: { complaint_id: complaintId, deleted_at: null },
    include: [{ model: ComplaintSectorAssignment, as: "departmentAssignments", attributes: ["department_id"] }],
    transaction,
  });
  return canViewComplaint(complaint, requester.user_id, requester.permissions);
};

// ------------------------------------------------------
//  GET RESOLUTIONS BY COMPLAINT ID
// ------------------------------------------------------
const getResolutionsByComplaintId = async (req, res) => {
  try {
    const { complaint_id } = req.params;

    // Validate UUID
    if (!isUuid(complaint_id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint UUID provided.",
      });
    }

    if (!(await canReadResolution(complaint_id, req.user))) return res.sendStatus(404);

    const resolutions = await ComplaintResolution.findAll({
      where: { complaint_id },
      include: [
        {
          model: User,
          as: "resolver",
          attributes: ["user_id", "full_name", "email"],
        },
        {
          model: ResolutionAttachment,
          as: "attachments",
          attributes: ["attachment_id", "created_at"],
        },
      ],
      order: latestFirst,
    });

    return res.status(200).json({
      success: true,
      data: resolutions,
      count: resolutions.length,
    });
  } catch (error) {
    console.error("FETCH COMPLAINT RESOLUTIONS ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ------------------------------------------------------
//  GET RESOLUTION BY ID
// ------------------------------------------------------
const getResolutionById = async (req, res) => {
  try {
    const { resolution_id } = req.params;

    // Validate UUID
    if (!isUuid(resolution_id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid resolution UUID provided.",
      });
    }

    const resolution = await ComplaintResolution.findOne({
      where: { resolution_id },
      include: [
        {
          model: Complaint,
          as: "complaint",
        },
        {
          model: User,
          as: "resolver",
          attributes: ["user_id", "full_name", "email"],
        },
        {
          model: ResolutionAttachment,
          as: "attachments",
          attributes: ["attachment_id", "created_at"],
        },
      ],
    });

    if (!resolution || !(await canReadResolution(resolution.complaint_id, req.user))) {
      return res.status(404).json({
        success: false,
        message: "Resolution not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: resolution,
    });
  } catch (error) {
    console.error("FETCH RESOLUTION BY ID ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ------------------------------------------------------
//  DELETE RESOLUTION (SOFT DELETE)
// ------------------------------------------------------
const deleteResolution = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { resolution_id } = req.params;
    const deleted_by = req.user.user_id;

    // Validate UUID
    if (!isUuid(resolution_id)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "Invalid resolution UUID provided.",
      });
    }

    const resolution = await ComplaintResolution.findOne({
      where: { resolution_id },
      include: [
        {
          model: Complaint,
          as: "complaint",
        },
        {
          model: User,
          as: "resolver",
        },
      ],
      transaction: t,
    });

    if (!resolution || !(await canReadResolution(resolution.complaint_id, req.user, t))) {
      await t.rollback();
      return res.status(404).json({
        success: false,
        message: "Resolution not found.",
      });
    }

    const complaint = await Complaint.findOne({
      where: { complaint_id: resolution.complaint_id, deleted_at: null },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    const latest = await ComplaintResolution.findOne({
      where: { complaint_id: resolution.complaint_id },
      order: latestFirst,
      transaction: t,
    });
    if (complaint?.status !== "resolved" || latest?.resolution_id !== resolution_id) {
      await t.rollback();
      return res.status(409).json({ success: false, message: "Only the current resolution can be removed." });
    }

    // 1. Delete resolution (hard delete or soft delete based on your model)
    await ComplaintResolution.destroy({
      where: { resolution_id },
      transaction: t,
    });

    // 2. Update complaint status back to previous state
    // You might want to change this logic based on your requirements
    await complaint.update(
      {
        status: "in_progress", // or whatever status it had before resolution
        updated_at: new Date(),
      },
      { transaction: t },
    );

    // 3. Delete associated attachments
    await ResolutionAttachment.destroy({
      where: { resolution_id },
      transaction: t,
    });

    // 4. Optional notification
    /*
    await NotificationService.notifyUsersOnResolutionDeletion(
      {
        complaint_id: complaint.complaint_id,
        resolution_id,
        deleted_by,
        deleted_at: new Date(),
      },
      t
    );
    */

    await t.commit();

    return res.status(200).json({
      success: true,
      message: "Resolution deleted successfully",
      deleted_resolution: {
        resolution_id,
        complaint_id: complaint.complaint_id,
        resolver_name: resolution.resolver.full_name,
        deleted_by,
        deleted_at: new Date(),
      },
    });
  } catch (error) {
    if (!t.finished) await t.rollback();
    console.error("DELETE RESOLUTION ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ------------------------------------------------------
//  GET LATEST RESOLUTION BY COMPLAINT ID
// ------------------------------------------------------
const getLatestResolutionByComplaintId = async (req, res) => {
  try {
    const { complaint_id } = req.params;

    // Validate UUID
    if (!isUuid(complaint_id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint UUID provided.",
      });
    }

    if (!(await canReadResolution(complaint_id, req.user))) return res.sendStatus(404);

    const resolution = await ComplaintResolution.findOne({
      where: { complaint_id },
      include: [
        {
          model: User,
          as: "resolver",
          attributes: ["user_id", "full_name", "email"],
        },
        {
          model: ResolutionAttachment,
          as: "attachments",
          attributes: ["attachment_id", "created_at"],
        },
      ],
      order: latestFirst,
    });

    if (!resolution) {
      return res.status(404).json({
        success: false,
        message: "No resolution found for this complaint.",
        complaint_id,
      });
    }

    return res.status(200).json({
      success: true,
      data: resolution,
    });
  } catch (error) {
    console.error("FETCH LATEST COMPLAINT RESOLUTION ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ------------------------------------------------------
//  GET RESOLUTIONS BY USER ID (resolved by user)
// ------------------------------------------------------
const getResolutionsByUserId = async (req, res) => {
  try {
    const { user_id } = req.params;

    // Validate UUID
    if (!isUuid(user_id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user UUID provided.",
      });
    }

    const resolutions = await ComplaintResolution.findAll({
      where: { resolved_by: user_id },
      include: [
        {
          model: Complaint,
          as: "complaint",
        },
        {
          model: ResolutionAttachment,
          as: "attachments",
          attributes: ["attachment_id", "created_at"],
        },
      ],
      order: latestFirst,
    });

    const entries = await Promise.all(resolutions.map(async (resolution) =>
      await canReadResolution(resolution.complaint_id, req.user) ? resolution : null,
    ));
    const visible = entries.filter(Boolean);

    return res.status(200).json({
      success: true,
      data: visible,
      count: visible.length,
    });
  } catch (error) {
    console.error("FETCH USER RESOLUTIONS ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

module.exports = {
  resolveComplaint,
  getResolutionsByComplaintId,
  getResolutionById,
  deleteResolution,
  getLatestResolutionByComplaintId,
  getResolutionsByUserId, // Bonus function
};
