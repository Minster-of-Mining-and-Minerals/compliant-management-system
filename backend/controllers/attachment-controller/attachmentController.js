"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { validate: isUuid } = require("uuid");
const { sequelize, Attachment } = require("../../models");
const {
  issueAttachmentToken,
  allowsAttachmentToken,
  attachmentPayload,
  findLinkedAttachments,
  mayClaimAttachments,
  resolveAttachmentPath,
} = require("../../services/attachmentAccess");

const uploadDirectory = path.resolve(__dirname, "../../uploads/attachments");
const inlineTypes = new Map([
  [".jpg", "image/jpeg"], [".jpeg", "image/jpeg"], [".png", "image/png"],
  [".pdf", "application/pdf"],
]);

const removeFile = async (filePath) => {
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Attachment file cleanup failed:", error.code);
  }
};

const uploadFiles = async (req, res) => {
  if (!req.files?.length) {
    return res.status(400).json({ success: false, message: "No files uploaded" });
  }

  const movedPaths = [];
  try {
    await fs.mkdir(uploadDirectory, { recursive: true });
    const attachments = await sequelize.transaction(async (transaction) => {
      const uploaded = [];
      for (const file of req.files) {
        const destination = path.join(uploadDirectory, file.filename);
        await fs.rename(file.path, destination);
        movedPaths.push(destination);
        const record = await Attachment.create({
          file_name: file.filename,
          file_path: path.join("uploads", "attachments", file.filename),
          uploaded_by: req.user?.user_id ?? null,
        }, { transaction });
        uploaded.push({
          ...attachmentPayload(record),
          claim_token: issueAttachmentToken(record.attachment_id, "claim"),
        });
      }
      return uploaded;
    });

    return res.status(201).json({ success: true, message: "Files uploaded successfully", attachments });
  } catch (error) {
    await Promise.all([...movedPaths, ...req.files.map((file) => file.path)].map(removeFile));
    console.error("Attachment upload failed:", error);
    return res.status(500).json({ success: false, message: "Error uploading files" });
  }
};

const deleteAttachment = async (req, res) => {
  const { attachment_id } = req.params;
  if (!isUuid(attachment_id)) return res.sendStatus(404);

  try {
    const removed = await sequelize.transaction(async (transaction) => {
      if (!(await mayClaimAttachments([attachment_id], {
        userId: req.user?.user_id,
        claims: { [attachment_id]: req.body?.claim_token },
        transaction,
      }))) return null;

      const file = await Attachment.findByPk(attachment_id, { transaction });
      await file.destroy({ transaction });
      return file;
    });

    if (!removed) return res.sendStatus(404);
    const filePath = resolveAttachmentPath(removed.file_path);
    if (filePath) await removeFile(filePath);
    return res.json({
      success: true,
      message: "Attachment deleted",
      deleted_attachment: { attachment_id, file_name: removed.file_name },
    });
  } catch (error) {
    console.error("Attachment deletion failed:", error);
    return res.status(500).json({ success: false, message: "Error deleting attachment" });
  }
};

const getAllAttachments = async (req, res) => {
  try {
    const files = await Attachment.findAll({
      where: { uploaded_by: req.user.user_id },
      order: [["created_at", "DESC"]],
      attributes: ["attachment_id", "file_name", "created_at"],
    });
    const linked = await findLinkedAttachments(files.map((file) => file.attachment_id));
    const attachments = files.filter((file) => !linked.has(file.attachment_id)).map(attachmentPayload);
    return res.set("Cache-Control", "private, no-store")
      .json({ success: true, count: attachments.length, attachments });
  } catch (error) {
    console.error("Could not list attachments:", error);
    return res.status(500).json({ success: false, message: "Error fetching attachments" });
  }
};

const downloadAttachment = async (req, res, next) => {
  const { attachment_id } = req.params;
  if (!isUuid(attachment_id) || !allowsAttachmentToken(req.query.token, attachment_id, "download")) {
    return res.sendStatus(404);
  }

  try {
    const file = await Attachment.findByPk(attachment_id);
    const filePath = file && resolveAttachmentPath(file.file_path);
    if (!filePath) return res.sendStatus(404);
    const mime = inlineTypes.get(path.extname(file.file_name).toLowerCase());
    if (!mime) res.attachment(file.file_name);
    return res
      .set("Cache-Control", "private, no-store")
      .set("Referrer-Policy", "no-referrer")
      .set("X-Content-Type-Options", "nosniff")
      .set("Content-Type", mime ?? "application/octet-stream")
      .sendFile(filePath, (error) => {
        if (error) next(error);
      });
  } catch (error) {
    next(error);
  }
};

module.exports = { uploadFiles, getAllAttachments, deleteAttachment, downloadAttachment };
