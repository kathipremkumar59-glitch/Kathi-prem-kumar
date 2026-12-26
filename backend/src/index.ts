import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./config/env.js";
import { diaryLogger } from "./core/logger.js";
import { rateLimitMiddleware } from "./core/rateLimiter.js";
import { monitoringMiddleware } from "./core/monitor.js";
import { backupManager } from "./core/backup.js";
import { aiRouter } from "./routes/aiRoutes.js";
import { systemRouter } from "./routes/systemRoutes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "../../web");

const app = express();

app.use(cors());
app.use(express.json({ limit: "15mb" }));

// Pillar 3: Real-time Monitoring middleware
app.use(monitoringMiddleware);

// Pillar 2: Rate Limiting Gatekeeper on all /api routes
app.use("/api", rateLimitMiddleware);

// Request Diary Logging for /api
app.use("/api", (req, _res, next) => {
  diaryLogger.debug("HTTP", `${req.method} ${req.path}`, { ip: req.ip });
  next();
});

// Health Check Endpoint
app.get("/health", (_req, res) => {
  res.json({
    status: "OK",
    app: env.appName,
    version: "2.0.0",
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use("/api/ai", aiRouter);
app.use("/api/system", systemRouter);

// Serve Kathi AI v2.0 Web HUD Dashboard
app.use(express.static(WEB_DIR));
app.get("*", (_req, res) => {
  res.sendFile(path.join(WEB_DIR, "index.html"));
});

// Global Error Handler (Pillar 1)
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  diaryLogger.critical("Express", "Unhandled server error", {
    message: err.message,
    stack: err.stack?.slice(0, 500),
  });
  res.status(500).json({ error: "Internal Server Error", message: err.message });
});

// Create initial startup backup & start automated backup scheduler (Pillar 4)
backupManager.createBackup("startup-auto");
const backupTimer = backupManager.startScheduler();

const server = app.listen(env.port, () => {
  diaryLogger.info("Server", `${env.appName} Cloud AI Gateway listening on http://localhost:${env.port}`, {
    env: env.nodeEnv,
    rateLimitPerSec: env.rateLimitMaxPerSecond,
  });
});

process.on("SIGTERM", () => {
  clearInterval(backupTimer);
  diaryLogger.info("Server", "Graceful shutdown initiated");
  server.close(() => process.exit(0));
});
