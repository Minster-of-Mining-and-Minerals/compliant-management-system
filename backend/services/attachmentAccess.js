"use strict";

const crypto = require("node:crypto");
const path = require("node:path");
const jwt = require("jsonwebtoken");
const { Attachment, ComplaintAttachment, ResolutionAttachment, User } = require("../models");

const attachmentKey = () => crypto.createHmac("sha256", process.env.JWT_SECRET)
  .update("cms-attachment-authorization:v1").digest();

const issueAttachmentToken = (id, purpose) => jwt.sign({}, attachmentKey(), {
  algorithm: "HS256",
  subject: String(id),
  audience: purpose,
  expiresIn: purpose === "claim" ? "24h" : "30m",
});

const allowsAttachmentToken = (token, id, purpose) => {
  if (typeof token !== "string" || token.length > 1024) return false;
  try {
    jwt.verify(token, attachmentKey(), {
      algorithms: ["HS256"],
      subject: String(id),
      audience: purpose,
    });
    return true;
  } catch {
    return false;
  }
};

const attachmentPayload = (file) => ({
  attachment_id: file.attachment_id,
  file_name: file.file_name,
  created_at: file.created_at,
  file_path: `/api/attachments/${file.attachment_id}/file?token=${issueAttachmentToken(file.attachment_id, "download")}`,
});

const complaintAttachmentPayload = (data) => {
  const withDownloads = (links) => (links || []).filter((link) => link.attachment).map((link) => ({
    ...link,
    attachment: attachmentPayload(link.attachment),
  }));
  return {
    ...data,
    attachments: withDownloads(data.attachments),
    resolution: (data.resolution || []).map((resolution) => ({
      ...resolution,
      attachments: withDownloads(resolution.attachments),
    })),
  };
};

const findLinkedAttachments = async (ids, transaction) => {
  if (!ids.length) return new Set();
  const [complaints, resolutions, profiles] = await Promise.all([
    ComplaintAttachment.findAll({ where: { attachment_id: ids }, attributes: ["attachment_id"], transaction }),
    ResolutionAttachment.findAll({ where: { attachment_id: ids }, attributes: ["attachment_id"], transaction }),
    User.findAll({ where: { profile_image_id: ids }, attributes: ["profile_image_id"], transaction }),
  ]);
  return new Set([
    ...complaints.map((link) => link.attachment_id),
    ...resolutions.map((link) => link.attachment_id),
    ...profiles.map((user) => user.profile_image_id),
  ]);
};

const mayClaimAttachments = async (ids, { userId, claims = {}, transaction }) => {
  if (!ids?.length) return true;
  if (new Set(ids).size !== ids.length) return false;
  const files = await Attachment.findAll({
    where: { attachment_id: ids },
    order: [["attachment_id", "ASC"]],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (files.length !== ids.length || files.some((file) =>
    !(userId && file.uploaded_by === userId) &&
    !allowsAttachmentToken(claims[file.attachment_id], file.attachment_id, "claim"),
  )) {
    return false;
  }

  return (await findLinkedAttachments(ids, transaction)).size === 0;
};

const resolveAttachmentPath = (filePath) => {
  const backend = path.resolve(__dirname, "..");
  const candidate = path.resolve(backend, filePath.replace(/\\/g, "/"));
  const roots = [path.join(backend, "uploads"), path.join(backend, "public", "uploads")];
  return roots.some((root) => candidate.startsWith(root + path.sep)) ? candidate : null;
};

module.exports = {
  issueAttachmentToken,
  allowsAttachmentToken,
  attachmentPayload,
  complaintAttachmentPayload,
  findLinkedAttachments,
  mayClaimAttachments,
  resolveAttachmentPath,
};
