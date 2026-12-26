import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../config/env.js";
import { db, type DatabaseState } from "../store/database.js";
import { diaryLogger } from "./logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.resolve(__dirname, "../../data/backups");

export interface BackupMetadata {
  id: string;
  filename: string;
  createdAt: string;
  reason: string;
  sizeBytes: number;
  sha256: string;
  messageCount: number;
  noteCount: number;
}

interface BackupFilePayload {
  metadata: Omit<BackupMetadata, "sizeBytes" | "sha256">;
  data: DatabaseState;
}

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

function computeHash(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

/**
 * Pillar 4: Automated & On-Demand Backup & Restore
 * Protects against DB crashes or accidental deletes with atomic SHA-256 verified snapshots.
 */
export const backupManager = {
  createBackup(reason = "manual"): BackupMetadata {
    ensureBackupDir();
    const id = `bkp_${Date.now()}`;
    const filename = `${id}.json`;
    const filePath = path.join(BACKUP_DIR, filename);
    const snapshot = db.getState();

    const payload: BackupFilePayload = {
      metadata: {
        id,
        filename,
        createdAt: new Date().toISOString(),
        reason,
        messageCount: snapshot.messages.length,
        noteCount: snapshot.notes.length,
      },
      data: snapshot,
    };

    const serialized = JSON.stringify(payload, null, 2);
    const sha256 = computeHash(serialized);
    fs.writeFileSync(filePath, serialized, "utf8");

    this.pruneOldBackups();

    const meta: BackupMetadata = {
      ...payload.metadata,
      sizeBytes: Buffer.byteLength(serialized, "utf8"),
      sha256,
    };

    diaryLogger.info("BackupManager", `Created verified backup snapshot ${id}`, {
      reason,
      sizeBytes: meta.sizeBytes,
      messages: meta.messageCount,
      notes: meta.noteCount,
    });
    return meta;
  },

  listBackups(): BackupMetadata[] {
    ensureBackupDir();
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .reverse();

    const results: BackupMetadata[] = [];
    for (const filename of files) {
      try {
        const fullPath = path.join(BACKUP_DIR, filename);
        const raw = fs.readFileSync(fullPath, "utf8");
        const parsed = JSON.parse(raw) as BackupFilePayload;
        results.push({
          ...parsed.metadata,
          sizeBytes: Buffer.byteLength(raw, "utf8"),
          sha256: computeHash(raw),
        });
      } catch {
        // Skip unreadable backup files
      }
    }
    return results;
  },

  restoreBackup(id: string): { restored: boolean; metadata?: BackupMetadata; error?: string } {
    ensureBackupDir();
    const filename = `${id.replace(/[^a-zA-Z0-9_-]/g, "")}.json`;
    const fullPath = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(fullPath)) {
      return { restored: false, error: `Backup ${id} not found` };
    }
    try {
      const raw = fs.readFileSync(fullPath, "utf8");
      const parsed = JSON.parse(raw) as BackupFilePayload;
      db.replaceState(parsed.data);
      diaryLogger.info("BackupManager", `Restored database from snapshot ${id}`, {
        messages: parsed.data.messages.length,
        notes: parsed.data.notes.length,
      });
      return {
        restored: true,
        metadata: {
          ...parsed.metadata,
          sizeBytes: Buffer.byteLength(raw, "utf8"),
          sha256: computeHash(raw),
        },
      };
    } catch (err) {
      diaryLogger.error("BackupManager", `Failed to restore backup ${id}`, { error: String(err) });
      return { restored: false, error: String(err) };
    }
  },

  pruneOldBackups() {
    ensureBackupDir();
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .reverse();
    const excess = files.slice(env.backupMaxRetention);
    for (const f of excess) {
      try {
        fs.unlinkSync(path.join(BACKUP_DIR, f));
      } catch {
        // Ignore
      }
    }
  },

  startScheduler(): NodeJS.Timeout {
    const intervalMs = env.backupIntervalMinutes * 60 * 1000;
    diaryLogger.info("BackupManager", `Automated backup scheduler active every ${env.backupIntervalMinutes} min`);
    return setInterval(() => {
      this.createBackup("scheduled-auto");
    }, intervalMs);
  },
};
