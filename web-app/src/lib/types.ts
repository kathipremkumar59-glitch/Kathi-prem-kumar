export type LanguageCode = "en" | "te" | "hi";
export type UserRole = "user" | "admin";
export type PlanType = "free" | "pro";
export type ChatMode = "chat" | "code" | "search" | "file";
export type AIProviderName = "gemini" | "openai" | "custom";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string;
  preferred_language: LanguageCode;
  role: UserRole;
  plan: PlanType;
  credits: number;
  last_daily_refill: string;
  pro_expires_at: string | null;
  is_blocked: boolean;
  blocked_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppSettings {
  id: number;
  chat_credit_cost: number;
  file_credit_cost: number;
  image_credit_cost: number;
  free_daily_credits: number;
  pro_monthly_credits: number;
  pro_price_inr: number;
  default_ai_provider: AIProviderName;
  default_ai_model: string;
  updated_at: string;
}

export interface Chat {
  id: string;
  user_id: string;
  title: string;
  mode: ChatMode;
  model: string | null;
  language: LanguageCode;
  created_at: string;
  updated_at: string;
}

export interface SearchSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface FileAttachmentMeta {
  id: string;
  file_name: string;
  file_type: string;
  file_size: number;
}

export interface Message {
  id: string;
  chat_id: string;
  user_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  sources: SearchSource[];
  attachments: FileAttachmentMeta[];
  provider: string | null;
  model: string | null;
  tokens_used: number;
  created_at: string;
}

export interface GeneratedImage {
  id: string;
  user_id: string;
  prompt: string;
  style: string;
  aspect_ratio: string;
  is_edit: boolean;
  image_url: string;
  storage_path: string | null;
  provider: string | null;
  model: string | null;
  created_at: string;
}

export interface UploadedFile {
  id: string;
  user_id: string;
  chat_id: string | null;
  file_name: string;
  file_type: string;
  file_size: number;
  storage_path: string | null;
  extracted_text: string;
  summary: string;
  created_at: string;
}

export interface CreditTransaction {
  id: string;
  user_id: string;
  amount: number;
  balance_after: number;
  action: string;
  description: string;
  request_id: string | null;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  user_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  amount_paise: number;
  currency: string;
  plan: string;
  credits_granted: number;
  status: "created" | "verified" | "failed" | "refunded";
  payment_method: string | null;
  created_at: string;
  verified_at: string | null;
}

export interface ApiUsageLog {
  id: string;
  user_id: string | null;
  provider: string;
  model: string;
  feature: string;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd: number;
  status: string;
  latency_ms: number;
  created_at: string;
}
