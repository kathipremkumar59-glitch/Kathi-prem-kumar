import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { v4 as uuidv4 } from "uuid";
import { diaryLogger } from "../core/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../../data");
const DB_FILE = path.join(DATA_DIR, "db.json");

export interface StoredMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  provider: string;
  model: string;
  timestamp: string;
  latencyMs?: number;
}

export interface StoredNote {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface DatabaseState {
  version: string;
  updatedAt: string;
  messages: StoredMessage[];
  notes: StoredNote[];
  preferences: {
    defaultProvider: "auto" | "gemini" | "openai" | "cloud";
    voiceEnabled: boolean;
    systemPrompt: string;
  };
}

function defaultState(): DatabaseState {
  return {
    version: "2.0.0",
    updatedAt: new Date().toISOString(),
    messages: [],
    notes: [
      {
        id: uuidv4(),
        title: "Kathi AI v2.0 Production Shield",
        content:
          "5 System Design Pillars Active: 1. Structured Diary Logging, 2. Token-Bucket Rate Limiting, 3. 24/7 Real-time Monitoring & Alerts, 4. Automated Backup & Restore, 5. .env Secrets Hygiene.",
        updatedAt: new Date().toISOString(),
      },
    ],
    preferences: {
      defaultProvider: "auto",
      voiceEnabled: true,
      systemPrompt:
        "You are Kathi AI (Jarvis X2), an advanced Cloud AI assistant powered by Gemini AI, OpenAI, and Cloud AI with full production system design safeguards.",
    },
  };
}

class LocalDatabase {
  private state: DatabaseState;

  constructor() {
    this.state = this.load();
  }

  private ensureDir() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  private load(): DatabaseState {
    this.ensureDir();
    if (!fs.existsSync(DB_FILE)) {
      const init = defaultState();
      fs.writeFileSync(DB_FILE, JSON.stringify(init, null, 2), "utf8");
      return init;
    }
    try {
      const raw = fs.readFileSync(DB_FILE, "utf8");
      return JSON.parse(raw) as DatabaseState;
    } catch (err) {
      diaryLogger.error("Database", "Database file corrupted, initializing clean state", {
        error: String(err),
      });
      return defaultState();
    }
  }

  private persist() {
    this.ensureDir();
    this.state.updatedAt = new Date().toISOString();
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.state, null, 2), "utf8");
    fs.renameSync(tmpFile, DB_FILE);
  }

  public getState(): DatabaseState {
    return structuredClone(this.state);
  }

  public replaceState(newState: DatabaseState) {
    this.state = structuredClone(newState);
    this.persist();
  }

  public addMessage(msg: Omit<StoredMessage, "id" | "timestamp">): StoredMessage {
    const full: StoredMessage = {
      ...msg,
      id: uuidv4(),
      timestamp: new Date().toISOString(),
    };
    this.state.messages.push(full);
    if (this.state.messages.length > 200) {
      this.state.messages = this.state.messages.slice(-200);
    }
    this.persist();
    return full;
  }

  public clearMessages() {
    this.state.messages = [];
    this.persist();
  }

  public addNote(title: string, content: string): StoredNote {
    const note: StoredNote = {
      id: uuidv4(),
      title,
      content,
      updatedAt: new Date().toISOString(),
    };
    this.state.notes.unshift(note);
    this.persist();
    return note;
  }

  public deleteNote(id: string): boolean {
    const before = this.state.notes.length;
    this.state.notes = this.state.notes.filter((n) => n.id !== id);
    if (this.state.notes.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public simulateAccidentalWipe() {
    this.state.messages = [];
    this.state.notes = [];
    this.persist();
    diaryLogger.critical("Database", "Simulated accidental database wipe! Restore from backup to recover.");
  }
}

export const db = new LocalDatabase();
