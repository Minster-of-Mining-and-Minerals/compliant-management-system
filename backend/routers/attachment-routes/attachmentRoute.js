const express = require("express");
const router = express.Router();

const upload = require("../../middlewares/uploadMiddleware");
const {
  uploadFiles,
  getAllAttachments,
  deleteAttachment,
  downloadAttachment,
} = require("../../controllers/attachment-controller/attachmentController");
const { authenticateToken } = require("../../middlewares/authMiddleware");
const { uploadLimiter, trackingLimiter } = require("../../middlewares/rateLimiters");

const authenticateIfProvided = (req, res, next) =>
  req.headers.authorization ? authenticateToken(req, res, next) : next();

router.post("/", uploadLimiter, authenticateIfProvided, upload.array("files", 5), uploadFiles);
router.get("/", authenticateToken, getAllAttachments);
router.get("/:attachment_id/file", trackingLimiter, downloadAttachment);
router.delete("/:attachment_id", uploadLimiter, authenticateIfProvided, deleteAttachment);

module.exports = router;
