import { db } from "@/lib/db/store";
import type { AIProviderName } from "@/lib/types";
import { geminiProvider } from "./providers/gemini";
import { customProvider, openaiProvider } from "./providers/openai";
import type { AIProvider } from "./providers/types";

const PROVIDERS: Record<AIProviderName, AIProvider> = {
  gemini: geminiProvider,
  openai: openaiProvider,
  custom: customProvider,
};

export async function getActiveAIProvider(preferred?: AIProviderName): Promise<AIProvider> {
  const settings = await db.getSettings();
  const target: AIProviderName =
    preferred ||
    (process.env.AI_PROVIDER as AIProviderName) ||
    settings.default_ai_provider ||
    "gemini";

  if (PROVIDERS[target]?.isConfigured()) {
    return PROVIDERS[target];
  }

  // Automatic fallback to any configured provider
  for (const key of ["gemini", "openai", "custom"] as AIProviderName[]) {
    if (PROVIDERS[key].isConfigured()) {
      return PROVIDERS[key];
    }
  }

  throw new Error(
    "No AI provider API key is configured. Please set GEMINI_API_KEY or OPENAI_API_KEY in .env.local."
  );
}

export function estimateCostUsd(
  provider: string,
  feature: string,
  inputTokens: number,
  outputTokens: number
): number {
  if (feature === "image") return 0.039;
  if (feature === "voice") return 0.005;
  if (provider === "openai") {
    return (inputTokens * 0.15 + outputTokens * 0.6) / 1_000_000;
  }
  // Gemini Helium / Flash approximate blended cost
  return (inputTokens * 0.1 + outputTokens * 0.4) / 1_000_000;
}

export const AVAILABLE_MODELS = [
  { id: "gemini-helium", label: "Gemini Helium (Fast)", provider: "gemini" as AIProviderName },
  { id: "gemini-4-neon", label: "Gemini 4 Neon (Frontier)", provider: "gemini" as AIProviderName },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon (Deep Coding)", provider: "gemini" as AIProviderName },
  { id: "gpt-4o-mini", label: "GPT-4o Mini", provider: "openai" as AIProviderName },
  { id: "gpt-4o", label: "GPT-4o", provider: "openai" as AIProviderName },
];
