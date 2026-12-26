import type { AIProviderName } from "@/lib/types";

export interface ModelCatalogItem {
  id: string;
  label: string;
  provider: AIProviderName;
  group: "Google Gemini" | "OpenAI" | "Cloud AI (OpenRouter / Groq / DeepSeek / Claude)";
  badge: string;
  capabilities: ("chat" | "code" | "vision" | "search" | "reasoning")[];
}

export const AVAILABLE_MODELS: ModelCatalogItem[] = [
  // ==================== GOOGLE GEMINI ====================
  {
    id: "gemini-helium",
    label: "Gemini Helium",
    provider: "gemini",
    group: "Google Gemini",
    badge: "Fast Default",
    capabilities: ["chat", "code", "vision", "search"],
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon",
    provider: "gemini",
    group: "Google Gemini",
    badge: "Frontier",
    capabilities: ["chat", "code", "vision", "search", "reasoning"],
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon",
    provider: "gemini",
    group: "Google Gemini",
    badge: "Deep Coding",
    capabilities: ["chat", "code", "vision", "reasoning"],
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    provider: "gemini",
    group: "Google Gemini",
    badge: "Ultra Fast",
    capabilities: ["chat", "code", "search"],
  },
  {
    id: "gemma-4-31b-it",
    label: "Gemma 4 31B",
    provider: "gemini",
    group: "Google Gemini",
    badge: "Open Weights",
    capabilities: ["chat", "code"],
  },

  // ==================== OPENAI ====================
  {
    id: "gpt-4.1",
    label: "OpenAI GPT-4.1",
    provider: "openai",
    group: "OpenAI",
    badge: "Flagship",
    capabilities: ["chat", "code", "vision", "reasoning"],
  },
  {
    id: "gpt-4.1-mini",
    label: "OpenAI GPT-4.1 Mini",
    provider: "openai",
    group: "OpenAI",
    badge: "Fast",
    capabilities: ["chat", "code", "vision"],
  },
  {
    id: "gpt-4o",
    label: "OpenAI GPT-4o",
    provider: "openai",
    group: "OpenAI",
    badge: "Multimodal",
    capabilities: ["chat", "code", "vision"],
  },
  {
    id: "gpt-4o-mini",
    label: "OpenAI GPT-4o Mini",
    provider: "openai",
    group: "OpenAI",
    badge: "Lite",
    capabilities: ["chat", "code", "vision"],
  },
  {
    id: "o4-mini",
    label: "OpenAI o4-mini",
    provider: "openai",
    group: "OpenAI",
    badge: "Reasoning",
    capabilities: ["chat", "code", "reasoning"],
  },
  {
    id: "o3-mini",
    label: "OpenAI o3-mini",
    provider: "openai",
    group: "OpenAI",
    badge: "Math & Code",
    capabilities: ["chat", "code", "reasoning"],
  },

  // ==================== CLOUD AI (OPENROUTER / GROQ / DEEPSEEK / CLAUDE / LLAMA) ====================
  {
    id: "anthropic/claude-3.7-sonnet",
    label: "Claude 3.7 Sonnet",
    provider: "custom",
    group: "Cloud AI (OpenRouter / Groq / DeepSeek / Claude)",
    badge: "Cloud Pro",
    capabilities: ["chat", "code", "reasoning"],
  },
  {
    id: "deepseek/deepseek-r1",
    label: "DeepSeek R1",
    provider: "custom",
    group: "Cloud AI (OpenRouter / Groq / DeepSeek / Claude)",
    badge: "Cloud Reasoning",
    capabilities: ["chat", "code", "reasoning"],
  },
  {
    id: "deepseek/deepseek-chat",
    label: "DeepSeek V3",
    provider: "custom",
    group: "Cloud AI (OpenRouter / Groq / DeepSeek / Claude)",
    badge: "Cloud Code",
    capabilities: ["chat", "code"],
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct",
    label: "Llama 3.3 70B",
    provider: "custom",
    group: "Cloud AI (OpenRouter / Groq / DeepSeek / Claude)",
    badge: "Cloud Fast",
    capabilities: ["chat", "code"],
  },
  {
    id: "qwen/qwen-2.5-coder-32b-instruct",
    label: "Qwen 2.5 Coder 32B",
    provider: "custom",
    group: "Cloud AI (OpenRouter / Groq / DeepSeek / Claude)",
    badge: "Code Specialist",
    capabilities: ["code", "chat"],
  },
  {
    id: "mistralai/mistral-large",
    label: "Mistral Large",
    provider: "custom",
    group: "Cloud AI (OpenRouter / Groq / DeepSeek / Claude)",
    badge: "Multilingual",
    capabilities: ["chat", "code"],
  },
];

export function resolveProviderForModel(modelId?: string): AIProviderName | undefined {
  if (!modelId) return undefined;
  const found = AVAILABLE_MODELS.find((m) => m.id === modelId);
  if (found) return found.provider;
  if (modelId.startsWith("gemini-") || modelId.startsWith("gemma-")) return "gemini";
  if (modelId.startsWith("gpt-") || modelId.startsWith("o1") || modelId.startsWith("o3") || modelId.startsWith("o4")) {
    return "openai";
  }
  return "custom";
}

export const MODEL_GROUPS: ModelCatalogItem["group"][] = [
  "Google Gemini",
  "OpenAI",
  "Cloud AI (OpenRouter / Groq / DeepSeek / Claude)",
];
