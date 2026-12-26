import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load from backend/.env first, then fallback to repo root .env
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

export interface EnvConfig {
  port: number;
  nodeEnv: string;
  appName: string;
  rateLimitMaxPerSecond: number;
  rateLimitWindowMs: number;
  rateLimitBurstCapacity: number;
  monitorCpuAlertPercent: number;
  monitorMemAlertPercent: number;
  monitorErrorRateAlertPercent: number;
  monitorLatencyAlertMs: number;
  alertWebhookUrl: string;
  backupIntervalMinutes: number;
  backupMaxRetention: number;
  geminiApiKey: string;
  geminiDefaultModel: string;
  openaiApiKey: string;
  openaiDefaultModel: string;
  cloudAiBaseUrl: string;
  cloudAiApiKey: string;
  cloudAiDefaultModel: string;
}

function num(val: string | undefined, fallback: number): number {
  const parsed = Number(val);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env: EnvConfig = {
  port: num(process.env.PORT, 8787),
  nodeEnv: process.env.NODE_ENV || "development",
  appName: process.env.APP_NAME || "Kathi-AI-Jarvis-X2",
  rateLimitMaxPerSecond: num(process.env.RATE_LIMIT_MAX_PER_SECOND, 100),
  rateLimitWindowMs: num(process.env.RATE_LIMIT_WINDOW_MS, 1000),
  rateLimitBurstCapacity: num(process.env.RATE_LIMIT_BURST_CAPACITY, 120),
  monitorCpuAlertPercent: num(process.env.MONITOR_CPU_ALERT_PERCENT, 85),
  monitorMemAlertPercent: num(process.env.MONITOR_MEM_ALERT_PERCENT, 85),
  monitorErrorRateAlertPercent: num(process.env.MONITOR_ERROR_RATE_ALERT_PERCENT, 10),
  monitorLatencyAlertMs: num(process.env.MONITOR_LATENCY_ALERT_MS, 2500),
  alertWebhookUrl: process.env.ALERT_WEBHOOK_URL || "",
  backupIntervalMinutes: num(process.env.BACKUP_INTERVAL_MINUTES, 30),
  backupMaxRetention: num(process.env.BACKUP_MAX_RETENTION, 20),
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiDefaultModel: process.env.GEMINI_DEFAULT_MODEL || "gemini-helium",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  openaiDefaultModel: process.env.OPENAI_DEFAULT_MODEL || "gpt-4o-mini",
  cloudAiBaseUrl: process.env.CLOUD_AI_BASE_URL || "",
  cloudAiApiKey: process.env.CLOUD_AI_API_KEY || "",
  cloudAiDefaultModel: process.env.CLOUD_AI_DEFAULT_MODEL || "openai/gpt-4o-mini",
};

/**
 * Pillar 5: Secrets Hygiene
 * Never expose raw API keys or tokens in API responses, logs, or UI.
 */
export function maskSecret(value: string): string {
  if (!value) return "NOT_CONFIGURED";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}••••••••${value.slice(-4)}`;
}

export function getSafeEnvStatus() {
  return {
    appName: env.appName,
    nodeEnv: env.nodeEnv,
    port: env.port,
    secretsProtected: true,
    dotenvLoaded: true,
    providers: {
      gemini: {
        configured: Boolean(env.geminiApiKey),
        keyPreview: maskSecret(env.geminiApiKey),
        defaultModel: env.geminiDefaultModel,
      },
      openai: {
        configured: Boolean(env.openaiApiKey),
        keyPreview: maskSecret(env.openaiApiKey),
        defaultModel: env.openaiDefaultModel,
      },
      cloudAi: {
        configured: Boolean(env.cloudAiBaseUrl && env.cloudAiApiKey),
        baseUrl: env.cloudAiBaseUrl || "NOT_CONFIGURED",
        keyPreview: maskSecret(env.cloudAiApiKey),
        defaultModel: env.cloudAiDefaultModel,
      },
    },
    safeguards: {
      rateLimitMaxPerSecond: env.rateLimitMaxPerSecond,
      rateLimitBurstCapacity: env.rateLimitBurstCapacity,
      monitorCpuAlertPercent: env.monitorCpuAlertPercent,
      monitorMemAlertPercent: env.monitorMemAlertPercent,
      monitorLatencyAlertMs: env.monitorLatencyAlertMs,
      backupIntervalMinutes: env.backupIntervalMinutes,
      alertWebhookConfigured: Boolean(env.alertWebhookUrl),
    },
  };
}
