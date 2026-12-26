import os from "node:os";
import type { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";
import { env } from "../config/env.js";
import { diaryLogger } from "./logger.js";

export interface SystemAlert {
  id: string;
  timestamp: string;
  severity: "WARNING" | "CRITICAL";
  metric: string;
  value: number;
  threshold: number;
  message: string;
  acknowledged: boolean;
}

export interface MonitoringSnapshot {
  status: "HEALTHY" | "DEGRADED" | "CRITICAL";
  uptimeSeconds: number;
  cpuPercent: number;
  memoryPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  totalRequests: number;
  errorCount: number;
  errorRatePercent: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  activeAlerts: number;
  timestamp: string;
}

const latencies: number[] = [];
const MAX_LATENCY_SAMPLES = 200;
const alerts: SystemAlert[] = [];
let totalRequests = 0;
let errorCount = 0;
let lastCpuUsage = process.cpuUsage();
let lastCpuCheckMs = Date.now();
let latestCpuPercent = 0;

function sampleCpuPercent(): number {
  const now = Date.now();
  const elapsedMs = Math.max(1, now - lastCpuCheckMs);
  const diff = process.cpuUsage(lastCpuUsage);
  lastCpuUsage = process.cpuUsage();
  lastCpuCheckMs = now;
  const totalCpuMs = (diff.user + diff.system) / 1000;
  const cores = Math.max(1, os.cpus().length);
  const pct = Math.min(100, Number(((totalCpuMs / (elapsedMs * cores)) * 100).toFixed(1)));
  latestCpuPercent = Number.isFinite(pct) ? pct : 0;
  return latestCpuPercent;
}

function pushAlert(severity: "WARNING" | "CRITICAL", metric: string, value: number, threshold: number, message: string) {
  // Deduplicate identical metric alerts within 30s
  const recent = alerts.find(
    (a) => a.metric === metric && !a.acknowledged && Date.now() - Date.parse(a.timestamp) < 30_000
  );
  if (recent) return;

  const alert: SystemAlert = {
    id: uuidv4(),
    timestamp: new Date().toISOString(),
    severity,
    metric,
    value,
    threshold,
    message,
    acknowledged: false,
  };
  alerts.unshift(alert);
  if (alerts.length > 100) alerts.pop();

  diaryLogger.error("SystemMonitor", `ALERT [${severity}] ${message}`, {
    metric,
    value,
    threshold,
  });

  if (env.alertWebhookUrl) {
    fetch(env.alertWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app: env.appName, alert }),
    }).catch(() => {
      // Ignore webhook delivery failures
    });
  }
}

/**
 * Pillar 3: Real-Time Monitoring & Instant Alerting
 * Watches CPU, Memory, Errors, and Response Time 24/7 (even at 2:00 AM) and fires alerts immediately.
 */
export const systemMonitor = {
  recordRequest(durationMs: number, statusCode: number) {
    totalRequests++;
    if (statusCode >= 500) {
      errorCount++;
    }
    latencies.push(durationMs);
    if (latencies.length > MAX_LATENCY_SAMPLES) {
      latencies.shift();
    }

    if (durationMs > env.monitorLatencyAlertMs) {
      pushAlert(
        "WARNING",
        "LATENCY_MS",
        Math.round(durationMs),
        env.monitorLatencyAlertMs,
        `High response latency detected: ${Math.round(durationMs)}ms (threshold: ${env.monitorLatencyAlertMs}ms)`
      );
    }

    const errRate = totalRequests > 5 ? (errorCount / totalRequests) * 100 : 0;
    if (errRate > env.monitorErrorRateAlertPercent) {
      pushAlert(
        "CRITICAL",
        "ERROR_RATE_PERCENT",
        Number(errRate.toFixed(1)),
        env.monitorErrorRateAlertPercent,
        `Server error rate spiked to ${errRate.toFixed(1)}%`
      );
    }
  },

  getSnapshot(): MonitoringSnapshot {
    const cpuPercent = sampleCpuPercent();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const memoryPercent = Number(((usedMem / totalMem) * 100).toFixed(1));

    if (cpuPercent > env.monitorCpuAlertPercent) {
      pushAlert(
        "CRITICAL",
        "CPU_PERCENT",
        cpuPercent,
        env.monitorCpuAlertPercent,
        `CPU utilization reached ${cpuPercent}%`
      );
    }
    if (memoryPercent > env.monitorMemAlertPercent) {
      pushAlert(
        "WARNING",
        "MEMORY_PERCENT",
        memoryPercent,
        env.monitorMemAlertPercent,
        `Memory usage reached ${memoryPercent}%`
      );
    }

    const sorted = [...latencies].sort((a, b) => a - b);
    const avgLatencyMs =
      sorted.length > 0 ? Math.round(sorted.reduce((sum, x) => sum + x, 0) / sorted.length) : 0;
    const p95LatencyMs =
      sorted.length > 0 ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]) : 0;
    const errorRatePercent = totalRequests > 0 ? Number(((errorCount / totalRequests) * 100).toFixed(2)) : 0;
    const activeAlerts = alerts.filter((a) => !a.acknowledged).length;

    let status: "HEALTHY" | "DEGRADED" | "CRITICAL" = "HEALTHY";
    if (alerts.some((a) => !a.acknowledged && a.severity === "CRITICAL")) {
      status = "CRITICAL";
    } else if (activeAlerts > 0) {
      status = "DEGRADED";
    }

    return {
      status,
      uptimeSeconds: Math.floor(process.uptime()),
      cpuPercent,
      memoryPercent,
      memoryUsedMb: Math.round(usedMem / (1024 * 1024)),
      memoryTotalMb: Math.round(totalMem / (1024 * 1024)),
      totalRequests,
      errorCount,
      errorRatePercent,
      avgLatencyMs,
      p95LatencyMs,
      activeAlerts,
      timestamp: new Date().toISOString(),
    };
  },

  getAlerts(): SystemAlert[] {
    return alerts;
  },

  acknowledgeAlert(id: string): boolean {
    const item = alerts.find((a) => a.id === id);
    if (!item) return false;
    item.acknowledged = true;
    return true;
  },

  triggerTestAlert(message = "2:00 AM Night-Watch Health Check Alert Test") {
    pushAlert("CRITICAL", "TEST_ALERT", 100, 85, message);
    return alerts[0];
  },
};

export function monitoringMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = performance.now();
  res.on("finish", () => {
    const duration = performance.now() - start;
    systemMonitor.recordRequest(duration, res.statusCode);
  });
  next();
}
