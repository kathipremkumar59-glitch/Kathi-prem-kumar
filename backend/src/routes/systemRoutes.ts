import { Router, type Request, type Response } from "express";
import { diaryLogger } from "../core/logger.js";
import { rateLimiter } from "../core/rateLimiter.js";
import { systemMonitor } from "../core/monitor.js";
import { backupManager } from "../core/backup.js";
import { getSafeEnvStatus } from "../config/env.js";
import { db } from "../store/database.js";

export const systemRouter = Router();

// Combined 5-Pillar System Design Health Dashboard
systemRouter.get("/overview", (_req: Request, res: Response) => {
  res.json({
    pillar1_logging: diaryLogger.getStats(),
    pillar2_rateLimit: rateLimiter.getStatus(),
    pillar3_monitoring: systemMonitor.getSnapshot(),
    pillar4_backups: {
      count: backupManager.listBackups().length,
      latest: backupManager.listBackups()[0] || null,
    },
    pillar5_env: getSafeEnvStatus(),
  });
});

// Pillar 1: Structured Diary Logs
systemRouter.get("/logs", (req: Request, res: Response) => {
  const { level, component, search, limit } = req.query;
  res.json({
    stats: diaryLogger.getStats(),
    logs: diaryLogger.getLogs({
      level: typeof level === "string" ? level : undefined,
      component: typeof component === "string" ? component : undefined,
      search: typeof search === "string" ? search : undefined,
      limit: limit ? Number(limit) : 100,
    }),
  });
});

systemRouter.post("/logs/test-error", (_req: Request, res: Response) => {
  const entry = diaryLogger.error(
    "UserAction",
    "Simulated user click exception captured with exact line trace",
    { action: "voice_trigger_click", device: "Kathi-AI-X2" }
  );
  res.json({ ok: true, entry });
});

// Pillar 2: Rate Limiting Gatekeeper
systemRouter.get("/rate-limit", (_req: Request, res: Response) => {
  res.json(rateLimiter.getStatus());
});

systemRouter.post("/rate-limit/config", (req: Request, res: Response) => {
  const { maxPerSecond, burstCapacity } = req.body || {};
  if (!maxPerSecond || Number(maxPerSecond) < 1) {
    res.status(400).json({ error: "maxPerSecond must be >= 1" });
    return;
  }
  rateLimiter.updateLimits(Number(maxPerSecond), burstCapacity ? Number(burstCapacity) : undefined);
  res.json(rateLimiter.getStatus());
});

systemRouter.post("/rate-limit/simulate", (req: Request, res: Response) => {
  const totalRequests = Math.min(10000, Math.max(10, Number(req.body?.totalRequests) || 1000));
  const result = rateLimiter.simulateTrafficSpike(totalRequests);
  res.json(result);
});

// Pillar 3: Real-time Monitoring & Alerts
systemRouter.get("/monitor", (_req: Request, res: Response) => {
  res.json({
    snapshot: systemMonitor.getSnapshot(),
    alerts: systemMonitor.getAlerts(),
  });
});

systemRouter.post("/monitor/test-alert", (req: Request, res: Response) => {
  const alert = systemMonitor.triggerTestAlert(req.body?.message);
  res.json({ ok: true, alert });
});

systemRouter.post("/monitor/alerts/:id/ack", (req: Request, res: Response) => {
  const ok = systemMonitor.acknowledgeAlert(String(req.params.id));
  res.json({ ok });
});

// Pillar 4: Backup & Restore
systemRouter.get("/backups", (_req: Request, res: Response) => {
  res.json({ backups: backupManager.listBackups() });
});

systemRouter.post("/backups/create", (req: Request, res: Response) => {
  const reason = typeof req.body?.reason === "string" ? req.body.reason : "manual-ui";
  const backup = backupManager.createBackup(reason);
  res.json({ ok: true, backup });
});

systemRouter.post("/backups/restore/:id", (req: Request, res: Response) => {
  const result = backupManager.restoreBackup(String(req.params.id));
  if (!result.restored) {
    res.status(404).json(result);
    return;
  }
  res.json(result);
});

systemRouter.post("/backups/simulate-crash", (_req: Request, res: Response) => {
  db.simulateAccidentalWipe();
  res.json({ ok: true, message: "Database wiped (simulated disaster). Click Restore on any backup to recover!" });
});

// Pillar 5: Environment Variables Status (Always Masked!)
systemRouter.get("/env", (_req: Request, res: Response) => {
  res.json(getSafeEnvStatus());
});

// Notes CRUD (demonstrates live data protected by Pillar 4 Backup & Restore)
systemRouter.get("/notes", (_req: Request, res: Response) => {
  res.json({ notes: db.getState().notes });
});

systemRouter.post("/notes", (req: Request, res: Response) => {
  const { title, content } = req.body || {};
  if (!title || !content) {
    res.status(400).json({ error: "title and content are required" });
    return;
  }
  const note = db.addNote(String(title), String(content));
  diaryLogger.info("Notes", "Created new note", { noteId: note.id });
  res.json({ ok: true, note });
});

systemRouter.delete("/notes/:id", (req: Request, res: Response) => {
  const ok = db.deleteNote(String(req.params.id));
  res.json({ ok });
});
