const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const bodyParser = require("body-parser");
const helmet = require("helmet");
const multer = require("multer");

dotenv.config();

const isProduction = process.env.NODE_ENV === "production";

// Refuse to start in production with a missing, weak or placeholder login-token secret
const jwtSecret = process.env.JWT_SECRET || "";
if (isProduction && (jwtSecret.length < 32 || jwtSecret.includes("CHANGE_ME"))) {
  console.error("JWT_SECRET must be set to a random string of at least 32 characters in production (e.g. openssl rand -hex 48).");
  process.exit(1);
}

// Process dates in UTC on the server regardless of host OS timezone
process.env.TZ = "UTC";

const { swaggerUi, swaggerSpec } = require("./swagger");
const { dateSerializationMiddleware } = require("./utils/dateSerializer");

// ================== Here Import Routes=================

const userRoute = require("./routers/user-routes/userRoutes");
const roleRoute = require("./routers/user-routes/roleRoutes");
const userRoleRoute = require("./routers/user-routes/userRoleRoutes");
const authRoute = require("./routers/user-routes/authRoutes");
const permissionRoute = require("./routers/user-routes/permissionRoutes");
const changePasswordRoutes = require("./routers/user-routes/passwordChangeRoutes");
const notificationRoute = require("./routers/user-routes/notificationRoutes");
const profileRoute = require("./routers/user-routes/profileRoutes");


// ================== Sector Routes ==========================
const sectorRoute = require("./routers/sector-routes/sectorRoutes");
const sectorRepresentativeRoute = require("./routers/sector-routes/sectorRepresentativeRoutes");

// ================== Compliant Routes ==========================
const complaintCategoryRoute = require("./routers/compliant-routes/compliantCategoryRoute");
const complaintRoute = require("./routers/compliant-routes/complaintRoutes");
const complaintResolutionRoute = require("./routers/compliant-routes/complaintResolutionRoutes");
const complaintAssignmentRoute = require("./routers/compliant-routes/complaintAssignmentRoutes");
const complaintSectorAssignmentRoute = require("./routers/compliant-routes/complaintSectorAssignmentRoutes");

// ================== Feedback Routes ==========================
const feedbackRoute = require("./routers/feedback-routes/feedbackRoutes");

// ================== Attachment Routes ==========================
const attachmentRoute = require("./routers/attachment-routes/attachmentRoute");

// ================== Dashboard Routes ==========================
const dashboardRoute = require("./routers/dashboard-routes/dashboardRoutes");

// ================== Satisfaction Survey Routes ==========================
const surveyRoute = require("./routers/survey-routes/surveyRoutes");

const { getCaptchaChallenge } = require("./middlewares/captchaMiddleware");
const { captchaChallengeLimiter } = require("./middlewares/rateLimiters");

const app = express();
const appServer = http.createServer(app);

app.disable("x-powered-by");
app.set("trust proxy", 1);

// Security headers. Same-site resource policy lets the frontend show uploaded
// files; the strict CSP also stops uploaded files from running scripts.
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "same-site" },
    contentSecurityPolicy: isProduction ? undefined : false,
  }),
);

// In production, never send internal error details (stack messages, SQL errors)
// to the browser; they are still written to the server log by each controller.
if (isProduction) {
  app.use((req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 500 && body && typeof body === "object" && !Array.isArray(body)) {
        const { error, stack, ...safe } = body;
        return json(safe);
      }
      return json(body);
    };
    next();
  });
}

app.use(
  express.json({
    verify: (req, res, buf) => {
      if (!buf.length) return; // allow empty body
      try {
        JSON.parse(buf);
      } catch (e) {
        // Don't throw the error after sending response
        const error = new Error("Invalid JSON payload");
        error.status = 400;
        error.expose = true;
        throw error;
      }
    },
  }),
);

app.use(bodyParser.json({ limit: "10mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "10mb" }));

// ===========Serve static files (PDFs, uploads)=====================
app.use(
  express.static(path.join(__dirname, "public"), {
    setHeaders: (res, filePath) => {
      res.set("Access-Control-Allow-Origin", "*");
      res.set("Access-Control-Allow-Methods", "GET,HEAD,OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type");
      if (filePath.endsWith(".pdf")) {
        res.set("Content-Disposition", "inline");
      }
    },
  }),
);

app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    setHeaders: (res, filePath) => {
      res.set("Access-Control-Allow-Origin", "*");
      res.set("Access-Control-Allow-Methods", "GET,HEAD,OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type");
    },
  }),
);

// ================== CORS Configuration ==================
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:4000",
  process.env.FRONTEND_URL,
].filter(Boolean);
const corsOptions = {
  // Production: only the official frontend. Nginx serves frontend and API from
  // one domain, so browsers normally do not need CORS at all there.
  origin: isProduction
    ? (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin))
    : true,
  methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
  credentials: true,
  optionsSuccessStatus: 204,
};
app.use(cors(corsOptions));

// Serialize all API date fields as ISO UTC strings
app.use(dateSerializationMiddleware);

// ================== Database Connection ==================
const { sequelize } = require("./models");

const connectWithRetry = async (retries = 10, delay = 5000) => {
  for (let i = 1; i <= retries; i++) {
    try {
      await sequelize.authenticate();
      console.log("✅ Database connected successfully");
      break;
    } catch (err) {
      console.error(`❌ DB connection failed (attempt ${i}/${retries}):`, err.message);
      if (i === retries) {
        console.error("Could not connect to DB after multiple attempts. Exiting...");
        process.exit(1);
      }
      await new Promise((res) => setTimeout(res, delay));
    }
  }
};

connectWithRetry();

// ================== Swagger Setup ==================
// API documentation is for developers only; it is not exposed in production.
if (!isProduction) {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

// ================== CAPTCHA ==================
app.get("/api/captcha/challenge", captchaChallengeLimiter, getCaptchaChallenge);

// ================== API Routes go here ==================

app.use("/api/users", userRoute);
app.use("/api/roles", roleRoute);
app.use("/api/user-roles", userRoleRoute);
app.use("/api/auth", authRoute);
app.use("/api/profile", profileRoute);

app.use("/api/change-password", changePasswordRoutes);
app.use("/api/auth/forgot-password", require("./routers/user-routes/forgotPasswordRoutes"));
app.use("/api/permissions", permissionRoute);
app.use("/api/notifications", notificationRoute);

// app.use("/api/issue-attachments", issueFileAttachmentRoutes);
// app.use("/api/attachments", fileAttachmentRoutes);

// ================== Api Sector Routes =====================
app.use("/api/sector-nodes", sectorRoute);
app.use("/api/sector-representatives", sectorRepresentativeRoute);

// ================== Api Complaint Category Routes =====================
app.use("/api/complaint-categories", complaintCategoryRoute);
app.use("/api/complaints", complaintRoute);
app.use("/api/complaint-assignments", complaintAssignmentRoute);
app.use("/api/complaint-sector-assignments", complaintSectorAssignmentRoute);
app.use("/api/complaint-resolutions", complaintResolutionRoute);

// ================== Api Feedback Routes =====================
app.use("/api/feedbacks", feedbackRoute);

// ================== Api Attachment Routes =====================
app.use("/api/attachments", attachmentRoute);

// ================== Api Dashboard Routes =====================
app.use("/api/dashboard", dashboardRoute);

// ================== Api Satisfaction Survey Routes =====================
app.use("/api/surveys", surveyRoute);

// ================== Root Endpoint ==================
app.get("/", (req, res) => {
  res.json({ message: "Welcome to Issue Tracking System API 🚀" });
});

// ================== Error Handler ==================
app.use((err, req, res, next) => {
  console.error("Error:", err.message);

  if (err instanceof multer.MulterError) {
    const messages = {
      LIMIT_FILE_SIZE: "Each file must be 20 MB or smaller.",
      LIMIT_FILE_COUNT: "You can upload up to 5 files at a time.",
      LIMIT_UNEXPECTED_FILE: "You can upload up to 5 files at a time.",
    };
    return res.status(400).json({
      success: false,
      message: messages[err.code] || "File upload failed.",
    });
  }

  const status = err.status || err.statusCode || 500;
  // Only show the error text when it was written for users (4xx / expose)
  const message =
    status < 500 || err.expose || !isProduction
      ? err.message || "Request failed"
      : "Internal Server Error";
  res.status(status).json({ success: false, message });
});

// ================== Start App Server ==================
const appPort = process.env.PORT || 4000;
appServer.listen(appPort, () => {
  console.log(` App server running at http://localhost:${appPort}`);
});

// ================== Socket.IO Setup ==================
const socketServer = http.createServer();
const io = new Server(socketServer, {
  cors: corsOptions,
});

const onlineUsers = new Map();

io.on("connection", (socket) => {
  const userId = socket.handshake.query.userId;

  if (userId) {
    onlineUsers.set(userId, socket.id);
    console.log(` User ${userId} connected: ${socket.id}`);
  }

  socket.on("disconnect", () => {
    onlineUsers.delete(userId);
    console.log(`User ${userId} disconnected`);
  });
});

const socketPort = process.env.SOCKET_PORT || 5000;
socketServer.listen(socketPort, () => {
  console.log(`Socket.IO server running at http://localhost:${socketPort}`);
});

// Make Socket.IO accessible globally
app.set("socketio", io);

module.exports = { appServer, io, onlineUsers };

// Expose the server using
// cloudflared tunnel --url http://localhost:4000
