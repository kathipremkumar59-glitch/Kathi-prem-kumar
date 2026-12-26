import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { v4 as uuidv4 } from "uuid";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_DIR = path.resolve(__dirname, "../../data/logs");
const LOG_FILE = path.join(LOG_DIR, "diary.jsonl");

export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR" | "CRITICAL";

export interface DiaryLogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  component: string;
  source: string;
  message: string;
  requestId?: string;
  meta?: Record<string, unknown>;
}

const MAX_MEMORY_LOGS = 500;
const memoryLogs: DiaryLogEntry[] = [];

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function captureCallerLocation(): string {
  const err = new Error();
  const stack = err.stack?.split("\n") || [];
  // Skip Error, captureCallerLocation, writeLog, and public helper
  for (let i = 3; i < stack.length; i++) {
    const line = stack[i]?.trim() || "";
    if (!line.includes("logger.ts") && !line.includes("logger.js")) {
      const match = line.match(/([^/\\()]+\.(?:ts|js):\d+:\d+)/);
      if (match) return match[1];
    }
  }
  return "system:0:0";
}

function redactSecrets(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (/key|token|secret|password|auth/i.test(k) && typeof v === "string") {
      clean[k] = v.length > 6 ? `${v.slice(0, 3)}***REDACTED***` : "***REDACTED***";
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

function writeLog(
  level: LogLevel,
  component: string,
  message: string,
  meta?: Record<string, unknown>,
  requestId?: string
): DiaryLogEntry {
  ensureLogDir();
  const entry: DiaryLogEntry = {
    id: uuidv4(),
    timestamp: new Date().toISOString(),
    level,
    component,
    source: captureCallerLocation(),
    message,
    requestId,
    meta: redactSecrets(meta),
  };

  memoryLogs.unshift(entry);
  if (memoryLogs.length > MAX_MEMORY_LOGS) {
    memoryLogs.pop();
  }

  try {
    fs.appendFileSync(LOG_FILE, JSON.stringify(entry) + "\n", "utf8");
  } catch {
    // Non-fatal if disk write temporarily fails
  }

  const tag = `[${entry.timestamp}] [${entry.level}] [${entry.component}] (${entry.source})`;
  if (level === "ERROR" || level === "CRITICAL") {
    console.error(`${tag} ${entry.message}`, entry.meta || "");
  } else {
    console.log(`${tag} ${entry.message}`);
  }

  return entry;
}

/**
 * Pillar 1: Structured Diary Logger
 * Records exact time, source file/line, component, and sanitized metadata for every event & bug.
 */
export const diaryLogger = {
  debug: (component: string, msg: string, meta?: Record<string, unknown>, reqId?: string) =>
    writeLog("DEBUG", component, msg, meta, reqId),
  info: (component: string, msg: string, meta?: Record<string, unknown>, reqId?: string) =>
    writeLog("INFO", component, msg, meta, reqId),
  warn: (component: string, msg: string, meta?: Record<string, unknown>, reqId?: string) =>
    writeLog("WARN", component, msg, meta, reqId),
  error: (component: string, msg: string, meta?: Record<string, unknown>, reqId?: string) =>
    writeLog("ERROR", component, msg, meta, reqId),
  critical: (component: string, msg: string, meta?: Record<string, unknown>, reqId?: string) =>
    writeLog("CRITICAL", component, msg, meta, reqId),

  getLogs(opts?: { level?: string; component?: string; search?: string; limit?: number }): DiaryLogEntry[] {
    let list = memoryLogs;
    if (opts?.level && opts.level !== "ALL") {
      list = list.filter((l) => l.level === opts.level?.toUpperCase());
    }
    if (opts?.component) {
      const comp = opts.component.toLowerCase();
      list = list.filter((l) => l.component.toLowerCase().includes(comp));
    }
    if (opts?.search) {
      const q = opts.search.toLowerCase();
      list = list.filter(
        (l) =>
          l.message.toLowerCase().includes(q) ||
          l.source.toLowerCase().includes(q) ||
          JSON.stringify(l.meta || {}).toLowerCase().includes(q)
      );
    }
    return list.slice(0, opts?.limit || 100);
  },

  getStats() {
    const counts: Record<LogLevel, number> = {
      DEBUG: 0,
      INFO: 0,
      WARN: 0,
      ERROR: 0,
      CRITICAL: 0,
    };
    for (const l of memoryLogs) {
      counts[l.level]++;
    }
    return {
      totalInMemory: memoryLogs.length,
      logFile: LOG_FILE,
      counts,
    };
  },
};
