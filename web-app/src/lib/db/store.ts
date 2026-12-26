import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/server";
import type {
  AIProviderName,
  ApiUsageLog,
  AppSettings,
  Chat,
  ChatMode,
  CreditTransaction,
  FileAttachmentMeta,
  GeneratedImage,
  LanguageCode,
  Message,
  PaymentRecord,
  PlanType,
  SearchSource,
  UploadedFile,
  UserProfile,
} from "@/lib/types";

interface LocalUserAuth {
  user_id: string;
  email: string;
  password_hash: string;
  reset_token?: string;
}

interface LocalStoreData {
  settings: AppSettings;
  profiles: UserProfile[];
  auth: LocalUserAuth[];
  chats: Chat[];
  messages: Message[];
  generated_images: GeneratedImage[];
  uploaded_files: UploadedFile[];
  credit_transactions: CreditTransaction[];
  payments: PaymentRecord[];
  api_usage_logs: ApiUsageLog[];
}

const DATA_DIR = path.join(process.cwd(), ".kathi-data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowIso(): string {
  return new Date().toISOString();
}

function defaultSettings(): AppSettings {
  return {
    id: 1,
    chat_credit_cost: 1,
    file_credit_cost: 3,
    image_credit_cost: 10,
    free_daily_credits: 50,
    pro_monthly_credits: 2000,
    pro_price_inr: 499,
    default_ai_provider: (process.env.AI_PROVIDER as AIProviderName) || "gemini",
    default_ai_model: process.env.GEMINI_DEFAULT_MODEL || "gemini-helium",
    updated_at: nowIso(),
  };
}

function hashSeedPassword(password: string): string {
  const salt = "kathi_seed_salt_2026";
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function createInitialLocalData(): LocalStoreData {
  const adminId = "00000000-0000-4000-8000-000000000001";
  const now = nowIso();
  const today = todayIsoDate();
  return {
    settings: defaultSettings(),
    profiles: [
      {
        id: adminId,
        email: "admin@kathiai.app",
        full_name: "Kathi Admin",
        avatar_url: "",
        preferred_language: "en",
        role: "admin",
        plan: "pro",
        credits: 2000,
        last_daily_refill: today,
        pro_expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
        is_blocked: false,
        blocked_reason: null,
        created_at: now,
        updated_at: now,
      },
    ],
    auth: [
      {
        user_id: adminId,
        email: "admin@kathiai.app",
        password_hash: hashSeedPassword("Admin@123"),
      },
    ],
    chats: [],
    messages: [],
    generated_images: [],
    uploaded_files: [],
    credit_transactions: [
      {
        id: crypto.randomUUID(),
        user_id: adminId,
        amount: 2000,
        balance_after: 2000,
        action: "admin_adjustment",
        description: "Initial admin Pro credits",
        request_id: null,
        created_at: now,
      },
    ],
    payments: [],
    api_usage_logs: [],
  };
}

// Global singleton across hot reloads in Next.js dev mode
const globalForStore = globalThis as unknown as {
  __kathiLocalStore?: LocalStoreData;
};

function loadLocalStore(): LocalStoreData {
  if (globalForStore.__kathiLocalStore) {
    return globalForStore.__kathiLocalStore;
  }
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as LocalStoreData;
      globalForStore.__kathiLocalStore = parsed;
      return parsed;
    }
  } catch {
    // Re-initialize if file is corrupted
  }
  const initial = createInitialLocalData();
  globalForStore.__kathiLocalStore = initial;
  saveLocalStore(initial);
  return initial;
}

function saveLocalStore(data: LocalStoreData) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmpFile, DATA_FILE);
  } catch {
    // Ignore read-only filesystem errors in edge environments
  }
}

export interface CreditOperationResult {
  success: boolean;
  balance?: number;
  deducted?: number;
  refunded?: number;
  required?: number;
  blocked?: boolean;
  error?: string;
}

export interface PaymentVerifyResult {
  success: boolean;
  already_processed?: boolean;
  credits_granted?: number;
  balance?: number;
  error?: string;
}

export const db = {
  isSupabaseMode(): boolean {
    return isSupabaseAdminConfigured();
  },

  // ==================== SETTINGS ====================
  async getSettings(): Promise<AppSettings> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin.from("app_settings").select("*").eq("id", 1).single();
      if (data) return data as AppSettings;
    }
    return { ...loadLocalStore().settings };
  },

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const admin = getSupabaseAdminClient();
    const updatedAt = nowIso();
    if (admin) {
      const { data, error } = await admin
        .from("app_settings")
        .update({ ...patch, updated_at: updatedAt })
        .eq("id", 1)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as AppSettings;
    }
    const store = loadLocalStore();
    store.settings = { ...store.settings, ...patch, id: 1, updated_at: updatedAt };
    saveLocalStore(store);
    return { ...store.settings };
  },

  // ==================== PROFILES & LOCAL AUTH ====================
  async getProfile(userId: string): Promise<UserProfile | null> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin.from("profiles").select("*").eq("id", userId).single();
      return (data as UserProfile) ?? null;
    }
    const store = loadLocalStore();
    const profile = store.profiles.find((p) => p.id === userId) ?? null;
    if (profile && profile.plan === "free" && profile.last_daily_refill < todayIsoDate()) {
      const refill = store.settings.free_daily_credits;
      profile.credits = Math.max(profile.credits, refill);
      profile.last_daily_refill = todayIsoDate();
      profile.updated_at = nowIso();
      store.credit_transactions.unshift({
        id: crypto.randomUUID(),
        user_id: profile.id,
        amount: refill,
        balance_after: profile.credits,
        action: "daily_refill",
        description: "Daily free plan credit reset",
        request_id: null,
        created_at: nowIso(),
      });
      saveLocalStore(store);
    }
    return profile ? { ...profile } : null;
  },

  async getProfileByEmail(email: string): Promise<UserProfile | null> {
    const normalized = email.trim().toLowerCase();
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("profiles")
        .select("*")
        .ilike("email", normalized)
        .single();
      return (data as UserProfile) ?? null;
    }
    const store = loadLocalStore();
    const found = store.profiles.find((p) => p.email.toLowerCase() === normalized);
    return found ? { ...found } : null;
  },

  async ensureProfile(input: {
    id: string;
    email: string;
    full_name?: string;
    avatar_url?: string;
  }): Promise<UserProfile> {
    const existing = await this.getProfile(input.id);
    if (existing) return existing;

    const settings = await this.getSettings();
    const now = nowIso();
    const adminEmails = (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const isAdmin = adminEmails.includes(input.email.toLowerCase());

    const newProfile: UserProfile = {
      id: input.id,
      email: input.email.toLowerCase(),
      full_name: input.full_name || input.email.split("@")[0] || "User",
      avatar_url: input.avatar_url || "",
      preferred_language: "en",
      role: isAdmin ? "admin" : "user",
      plan: "free",
      credits: settings.free_daily_credits,
      last_daily_refill: todayIsoDate(),
      pro_expires_at: null,
      is_blocked: false,
      blocked_reason: null,
      created_at: now,
      updated_at: now,
    };

    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from("profiles")
        .upsert(newProfile)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as UserProfile;
    }

    const store = loadLocalStore();
    store.profiles.push(newProfile);
    store.credit_transactions.unshift({
      id: crypto.randomUUID(),
      user_id: newProfile.id,
      amount: newProfile.credits,
      balance_after: newProfile.credits,
      action: "daily_refill",
      description: "Welcome free plan credits",
      request_id: null,
      created_at: now,
    });
    saveLocalStore(store);
    return { ...newProfile };
  },

  async createLocalAuthUser(input: {
    email: string;
    passwordHash: string;
    fullName: string;
  }): Promise<UserProfile> {
    const store = loadLocalStore();
    const normalized = input.email.trim().toLowerCase();
    if (store.auth.some((a) => a.email.toLowerCase() === normalized)) {
      throw new Error("An account with this email already exists.");
    }
    const id = crypto.randomUUID();
    store.auth.push({
      user_id: id,
      email: normalized,
      password_hash: input.passwordHash,
    });
    saveLocalStore(store);
    return this.ensureProfile({
      id,
      email: normalized,
      full_name: input.fullName,
    });
  },

  getLocalAuthByEmail(email: string): LocalUserAuth | null {
    const store = loadLocalStore();
    const normalized = email.trim().toLowerCase();
    return store.auth.find((a) => a.email.toLowerCase() === normalized) ?? null;
  },

  setLocalResetToken(email: string, token: string): boolean {
    const store = loadLocalStore();
    const normalized = email.trim().toLowerCase();
    const entry = store.auth.find((a) => a.email.toLowerCase() === normalized);
    if (!entry) return false;
    entry.reset_token = token;
    saveLocalStore(store);
    return true;
  },

  resetLocalPassword(email: string, token: string, newPasswordHash: string): boolean {
    const store = loadLocalStore();
    const normalized = email.trim().toLowerCase();
    const entry = store.auth.find(
      (a) => a.email.toLowerCase() === normalized && a.reset_token === token
    );
    if (!entry) return false;
    entry.password_hash = newPasswordHash;
    entry.reset_token = undefined;
    saveLocalStore(store);
    return true;
  },

  async updateProfile(
    userId: string,
    patch: Partial<
      Pick<
        UserProfile,
        "full_name" | "avatar_url" | "preferred_language" | "is_blocked" | "blocked_reason" | "plan" | "role" | "credits"
      >
    >
  ): Promise<UserProfile> {
    const admin = getSupabaseAdminClient();
    const updatedAt = nowIso();
    if (admin) {
      const { data, error } = await admin
        .from("profiles")
        .update({ ...patch, updated_at: updatedAt })
        .eq("id", userId)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as UserProfile;
    }
    const store = loadLocalStore();
    const profile = store.profiles.find((p) => p.id === userId);
    if (!profile) throw new Error("Profile not found");
    if (typeof patch.credits === "number" && patch.credits < 0) {
      throw new Error("Credits cannot be negative");
    }
    Object.assign(profile, patch, { updated_at: updatedAt });
    saveLocalStore(store);
    return { ...profile };
  },

  async listProfiles(): Promise<UserProfile[]> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });
      return (data as UserProfile[]) ?? [];
    }
    return [...loadLocalStore().profiles].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  // ==================== ATOMIC CREDITS (NEVER NEGATIVE) ====================
  async deductCredits(
    userId: string,
    amount: number,
    action: string,
    description: string,
    requestId?: string
  ): Promise<CreditOperationResult> {
    if (amount <= 0) return { success: true };

    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin.rpc("deduct_credits", {
        p_user_id: userId,
        p_amount: amount,
        p_action: action,
        p_description: description,
        p_request_id: requestId ?? null,
      });
      if (error) {
        return { success: false, error: error.message };
      }
      return data as CreditOperationResult;
    }

    // Synchronous atomic execution in Node single-threaded event loop — zero race conditions
    const store = loadLocalStore();
    const profile = store.profiles.find((p) => p.id === userId);
    if (!profile) {
      return { success: false, error: "User profile not found" };
    }
    if (profile.is_blocked) {
      return {
        success: false,
        blocked: true,
        error: profile.blocked_reason || "Your account has been suspended by an administrator.",
      };
    }

    // Daily refill check for Free plan
    if (profile.plan === "free" && profile.last_daily_refill < todayIsoDate()) {
      const refill = store.settings.free_daily_credits;
      profile.credits = Math.max(profile.credits, refill);
      profile.last_daily_refill = todayIsoDate();
      store.credit_transactions.unshift({
        id: crypto.randomUUID(),
        user_id: userId,
        amount: refill,
        balance_after: profile.credits,
        action: "daily_refill",
        description: "Daily free plan credit reset",
        request_id: null,
        created_at: nowIso(),
      });
    }

    if (profile.credits < amount) {
      return {
        success: false,
        error: "Insufficient credits",
        balance: profile.credits,
        required: amount,
      };
    }

    profile.credits -= amount;
    profile.updated_at = nowIso();

    store.credit_transactions.unshift({
      id: crypto.randomUUID(),
      user_id: userId,
      amount: -amount,
      balance_after: profile.credits,
      action,
      description,
      request_id: requestId ?? null,
      created_at: nowIso(),
    });
    saveLocalStore(store);

    return {
      success: true,
      balance: profile.credits,
      deducted: amount,
    };
  },

  async refundCredits(
    userId: string,
    amount: number,
    action: string,
    description = "Automatic refund after request failure",
    requestId?: string
  ): Promise<CreditOperationResult> {
    if (amount <= 0) return { success: true };

    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin.rpc("refund_credits", {
        p_user_id: userId,
        p_amount: amount,
        p_action: action,
        p_description: description,
        p_request_id: requestId ?? null,
      });
      if (error) return { success: false, error: error.message };
      return data as CreditOperationResult;
    }

    const store = loadLocalStore();
    const profile = store.profiles.find((p) => p.id === userId);
    if (!profile) return { success: false, error: "User not found" };

    profile.credits += amount;
    profile.updated_at = nowIso();
    store.credit_transactions.unshift({
      id: crypto.randomUUID(),
      user_id: userId,
      amount,
      balance_after: profile.credits,
      action: "refund",
      description,
      request_id: requestId ?? null,
      created_at: nowIso(),
    });
    saveLocalStore(store);
    return { success: true, balance: profile.credits, refunded: amount };
  },

  async adminAdjustCredits(
    userId: string,
    delta: number,
    description = "Admin credit adjustment"
  ): Promise<UserProfile> {
    const profile = await this.getProfile(userId);
    if (!profile) throw new Error("User not found");
    const newBalance = Math.max(0, profile.credits + delta);
    const actualDelta = newBalance - profile.credits;
    const updated = await this.updateProfile(userId, { credits: newBalance });

    const admin = getSupabaseAdminClient();
    if (admin) {
      await admin.from("credit_transactions").insert({
        user_id: userId,
        amount: actualDelta,
        balance_after: newBalance,
        action: "admin_adjustment",
        description,
      });
    } else {
      const store = loadLocalStore();
      store.credit_transactions.unshift({
        id: crypto.randomUUID(),
        user_id: userId,
        amount: actualDelta,
        balance_after: newBalance,
        action: "admin_adjustment",
        description,
        request_id: null,
        created_at: nowIso(),
      });
      saveLocalStore(store);
    }
    return updated;
  },

  async listCreditTransactions(userId?: string, limit = 100): Promise<CreditTransaction[]> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      let query = admin
        .from("credit_transactions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (userId) query = query.eq("user_id", userId);
      const { data } = await query;
      return (data as CreditTransaction[]) ?? [];
    }
    const store = loadLocalStore();
    const list = userId
      ? store.credit_transactions.filter((tx) => tx.user_id === userId)
      : store.credit_transactions;
    return list.slice(0, limit);
  },

  // ==================== CHATS & MESSAGES ====================
  async listChats(userId: string, search?: string): Promise<Chat[]> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      let query = admin
        .from("chats")
        .select("*")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false });
      if (search?.trim()) {
        query = query.ilike("title", `%${search.trim()}%`);
      }
      const { data } = await query;
      return (data as Chat[]) ?? [];
    }
    const store = loadLocalStore();
    let list = store.chats.filter((c) => c.user_id === userId);
    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((c) => c.title.toLowerCase().includes(q));
    }
    return list.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  },

  async createChat(input: {
    userId: string;
    title?: string;
    mode?: ChatMode;
    model?: string;
    language?: LanguageCode;
  }): Promise<Chat> {
    const now = nowIso();
    const chat: Chat = {
      id: crypto.randomUUID(),
      user_id: input.userId,
      title: input.title || "New Chat",
      mode: input.mode || "chat",
      model: input.model || null,
      language: input.language || "en",
      created_at: now,
      updated_at: now,
    };
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin.from("chats").insert(chat).select("*").single();
      if (error) throw new Error(error.message);
      return data as Chat;
    }
    const store = loadLocalStore();
    store.chats.unshift(chat);
    saveLocalStore(store);
    return { ...chat };
  },

  async getChat(chatId: string, userId: string): Promise<Chat | null> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("chats")
        .select("*")
        .eq("id", chatId)
        .eq("user_id", userId)
        .single();
      return (data as Chat) ?? null;
    }
    const store = loadLocalStore();
    return store.chats.find((c) => c.id === chatId && c.user_id === userId) ?? null;
  },

  async renameChat(chatId: string, userId: string, title: string): Promise<Chat | null> {
    const cleanTitle = title.trim().slice(0, 120) || "Untitled Chat";
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("chats")
        .update({ title: cleanTitle, updated_at: nowIso() })
        .eq("id", chatId)
        .eq("user_id", userId)
        .select("*")
        .single();
      return (data as Chat) ?? null;
    }
    const store = loadLocalStore();
    const chat = store.chats.find((c) => c.id === chatId && c.user_id === userId);
    if (!chat) return null;
    chat.title = cleanTitle;
    chat.updated_at = nowIso();
    saveLocalStore(store);
    return { ...chat };
  },

  async deleteChat(chatId: string, userId: string): Promise<boolean> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { error } = await admin
        .from("chats")
        .delete()
        .eq("id", chatId)
        .eq("user_id", userId);
      return !error;
    }
    const store = loadLocalStore();
    const before = store.chats.length;
    store.chats = store.chats.filter((c) => !(c.id === chatId && c.user_id === userId));
    store.messages = store.messages.filter((m) => !(m.chat_id === chatId && m.user_id === userId));
    saveLocalStore(store);
    return store.chats.length < before;
  },

  async listMessages(chatId: string, userId: string): Promise<Message[]> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("messages")
        .select("*")
        .eq("chat_id", chatId)
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      return (data as Message[]) ?? [];
    }
    const store = loadLocalStore();
    return store.messages
      .filter((m) => m.chat_id === chatId && m.user_id === userId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  },

  async addMessage(input: {
    chatId: string;
    userId: string;
    role: "user" | "assistant" | "system";
    content: string;
    sources?: SearchSource[];
    attachments?: FileAttachmentMeta[];
    provider?: string | null;
    model?: string | null;
    tokensUsed?: number;
  }): Promise<Message> {
    const now = nowIso();
    const msg: Message = {
      id: crypto.randomUUID(),
      chat_id: input.chatId,
      user_id: input.userId,
      role: input.role,
      content: input.content,
      sources: input.sources ?? [],
      attachments: input.attachments ?? [],
      provider: input.provider ?? null,
      model: input.model ?? null,
      tokens_used: input.tokensUsed ?? 0,
      created_at: now,
    };
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin.from("messages").insert(msg).select("*").single();
      if (error) throw new Error(error.message);
      await admin
        .from("chats")
        .update({ updated_at: now })
        .eq("id", input.chatId)
        .eq("user_id", input.userId);
      return data as Message;
    }
    const store = loadLocalStore();
    store.messages.push(msg);
    const chat = store.chats.find((c) => c.id === input.chatId && c.user_id === input.userId);
    if (chat) chat.updated_at = now;
    saveLocalStore(store);
    return { ...msg };
  },

  async deleteLastAssistantMessage(chatId: string, userId: string): Promise<void> {
    const messages = await this.listMessages(chatId, userId);
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;

    const admin = getSupabaseAdminClient();
    if (admin) {
      await admin.from("messages").delete().eq("id", last.id).eq("user_id", userId);
      return;
    }
    const store = loadLocalStore();
    store.messages = store.messages.filter((m) => m.id !== last.id);
    saveLocalStore(store);
  },

  // ==================== GENERATED IMAGES ====================
  async listImages(userId: string): Promise<GeneratedImage[]> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("generated_images")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      return (data as GeneratedImage[]) ?? [];
    }
    return loadLocalStore()
      .generated_images.filter((img) => img.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async saveImage(input: Omit<GeneratedImage, "id" | "created_at">): Promise<GeneratedImage> {
    const record: GeneratedImage = {
      ...input,
      id: crypto.randomUUID(),
      created_at: nowIso(),
    };
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from("generated_images")
        .insert(record)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as GeneratedImage;
    }
    const store = loadLocalStore();
    store.generated_images.unshift(record);
    saveLocalStore(store);
    return { ...record };
  },

  async deleteImage(imageId: string, userId: string): Promise<boolean> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { error } = await admin
        .from("generated_images")
        .delete()
        .eq("id", imageId)
        .eq("user_id", userId);
      return !error;
    }
    const store = loadLocalStore();
    const before = store.generated_images.length;
    store.generated_images = store.generated_images.filter(
      (i) => !(i.id === imageId && i.user_id === userId)
    );
    saveLocalStore(store);
    return store.generated_images.length < before;
  },

  // ==================== UPLOADED FILES ====================
  async listFiles(userId: string): Promise<UploadedFile[]> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("uploaded_files")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      return (data as UploadedFile[]) ?? [];
    }
    return loadLocalStore()
      .uploaded_files.filter((f) => f.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async getFile(fileId: string, userId: string): Promise<UploadedFile | null> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("uploaded_files")
        .select("*")
        .eq("id", fileId)
        .eq("user_id", userId)
        .single();
      return (data as UploadedFile) ?? null;
    }
    return (
      loadLocalStore().uploaded_files.find(
        (f) => f.id === fileId && f.user_id === userId
      ) ?? null
    );
  },

  async saveFile(input: Omit<UploadedFile, "id" | "created_at">): Promise<UploadedFile> {
    const record: UploadedFile = {
      ...input,
      id: crypto.randomUUID(),
      created_at: nowIso(),
    };
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from("uploaded_files")
        .insert(record)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as UploadedFile;
    }
    const store = loadLocalStore();
    store.uploaded_files.unshift(record);
    saveLocalStore(store);
    return { ...record };
  },

  // ==================== PAYMENTS (IDEMPOTENT) ====================
  async createPaymentOrder(input: {
    userId: string;
    orderId: string;
    amountPaise: number;
    plan?: PlanType;
  }): Promise<PaymentRecord> {
    const record: PaymentRecord = {
      id: crypto.randomUUID(),
      user_id: input.userId,
      razorpay_order_id: input.orderId,
      razorpay_payment_id: null,
      razorpay_signature: null,
      amount_paise: input.amountPaise,
      currency: "INR",
      plan: input.plan || "pro",
      credits_granted: 0,
      status: "created",
      payment_method: null,
      created_at: nowIso(),
      verified_at: null,
    };
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin.from("payments").insert(record).select("*").single();
      if (error) throw new Error(error.message);
      return data as PaymentRecord;
    }
    const store = loadLocalStore();
    store.payments.unshift(record);
    saveLocalStore(store);
    return { ...record };
  },

  async verifyAndCreditPayment(
    orderId: string,
    paymentId: string,
    signature: string,
    method = "upi/card"
  ): Promise<PaymentVerifyResult> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data, error } = await admin.rpc("verify_and_credit_payment", {
        p_order_id: orderId,
        p_payment_id: paymentId,
        p_signature: signature,
        p_method: method,
      });
      if (error) return { success: false, error: error.message };
      return data as PaymentVerifyResult;
    }

    // Synchronous atomic idempotency check in local mode
    const store = loadLocalStore();
    const payment = store.payments.find((p) => p.razorpay_order_id === orderId);
    if (!payment) return { success: false, error: "Payment order not found" };

    if (payment.status === "verified") {
      return {
        success: true,
        already_processed: true,
        credits_granted: payment.credits_granted,
      };
    }

    if (
      store.payments.some(
        (p) => p.razorpay_payment_id === paymentId && p.status === "verified"
      )
    ) {
      return {
        success: true,
        already_processed: true,
        credits_granted: 0,
      };
    }

    const creditsToAdd = store.settings.pro_monthly_credits;
    payment.razorpay_payment_id = paymentId;
    payment.razorpay_signature = signature;
    payment.payment_method = method;
    payment.credits_granted = creditsToAdd;
    payment.status = "verified";
    payment.verified_at = nowIso();

    const profile = store.profiles.find((p) => p.id === payment.user_id);
    if (!profile) return { success: false, error: "User profile not found" };

    profile.plan = "pro";
    profile.credits += creditsToAdd;
    profile.pro_expires_at = new Date(Date.now() + 30 * 86400_000).toISOString();
    profile.updated_at = nowIso();

    store.credit_transactions.unshift({
      id: crypto.randomUUID(),
      user_id: profile.id,
      amount: creditsToAdd,
      balance_after: profile.credits,
      action: "pro_purchase",
      description: `Pro Plan Razorpay Payment (${paymentId})`,
      request_id: paymentId,
      created_at: nowIso(),
    });
    saveLocalStore(store);

    return {
      success: true,
      already_processed: false,
      credits_granted: creditsToAdd,
      balance: profile.credits,
    };
  },

  async listPayments(userId?: string): Promise<PaymentRecord[]> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      let query = admin
        .from("payments")
        .select("*")
        .order("created_at", { ascending: false });
      if (userId) query = query.eq("user_id", userId);
      const { data } = await query;
      return (data as PaymentRecord[]) ?? [];
    }
    const store = loadLocalStore();
    return userId
      ? store.payments.filter((p) => p.user_id === userId)
      : [...store.payments];
  },

  // ==================== API USAGE & COST LOGS ====================
  async logApiUsage(input: Omit<ApiUsageLog, "id" | "created_at">): Promise<void> {
    const record: ApiUsageLog = {
      ...input,
      id: crypto.randomUUID(),
      created_at: nowIso(),
    };
    const admin = getSupabaseAdminClient();
    if (admin) {
      await admin.from("api_usage_logs").insert(record);
      return;
    }
    const store = loadLocalStore();
    store.api_usage_logs.unshift(record);
    if (store.api_usage_logs.length > 500) {
      store.api_usage_logs = store.api_usage_logs.slice(0, 500);
    }
    saveLocalStore(store);
  },

  async listApiUsageLogs(limit = 200): Promise<ApiUsageLog[]> {
    const admin = getSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("api_usage_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      return (data as ApiUsageLog[]) ?? [];
    }
    return loadLocalStore().api_usage_logs.slice(0, limit);
  },
};
