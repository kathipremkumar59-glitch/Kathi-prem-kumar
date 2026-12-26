import { db } from "@/lib/db/store";
import type { AIProviderName } from "@/lib/types";
import { AVAILABLE_MODELS, resolveProviderForModel } from "./models";
import { geminiProvider } from "./providers/gemini";
import { customProvider, openaiProvider } from "./providers/openai";
import type { AIProvider } from "./providers/types";

const PROVIDERS: Record<AIProviderName, AIProvider> = {
  gemini: geminiProvider,
  openai: openaiProvider,
  custom: customProvider,
};

export interface ResolvedProvider {
  provider: AIProvider;
  model: string;
  fellBack: boolean;
}

export function getProviderStatus(): Record<AIProviderName, boolean> {
  return {
    gemini: geminiProvider.isConfigured(),
    openai: openaiProvider.isConfigured(),
    custom: customProvider.isConfigured(),
  };
}

/**
 * Smart multi-provider orchestrator:
 * 1. Routes to the exact provider matching the requested model (Gemini, OpenAI, or Cloud AI).
 * 2. Automatically fails over to the next configured provider if the requested one has no API key.
 */
export async function resolveAIProvider(options?: {
  preferredProvider?: AIProviderName;
  requestedModel?: string;
}): Promise<ResolvedProvider> {
  const settings = await db.getSettings();
  const modelProvider = resolveProviderForModel(options?.requestedModel);
  const primaryTarget: AIProviderName =
    modelProvider ||
    options?.preferredProvider ||
    (process.env.AI_PROVIDER as AIProviderName) ||
    settings.default_ai_provider ||
    "gemini";

  if (PROVIDERS[primaryTarget]?.isConfigured()) {
    return {
      provider: PROVIDERS[primaryTarget],
      model: options?.requestedModel || getDefaultModelForProvider(primaryTarget, settings.default_ai_model),
      fellBack: false,
    };
  }

  // Zero-downtime failover across configured providers
  const failoverOrder: AIProviderName[] = ["gemini", "openai", "custom"];
  for (const key of failoverOrder) {
    if (PROVIDERS[key].isConfigured()) {
      return {
        provider: PROVIDERS[key],
        model: getDefaultModelForProvider(key, settings.default_ai_model),
        fellBack: true,
      };
    }
  }

  throw new Error(
    "No AI provider API key is configured. Add GEMINI_API_KEY, OPENAI_API_KEY, or CUSTOM_AI_API_KEY on the server."
  );
}

export async function getActiveAIProvider(
  preferred?: AIProviderName,
  requestedModel?: string
): Promise<AIProvider> {
  const resolved = await resolveAIProvider({
    preferredProvider: preferred,
    requestedModel,
  });
  return resolved.provider;
}

function getDefaultModelForProvider(
  provider: AIProviderName,
  configuredDefault: string
): string {
  if (provider === "gemini") {
    return resolveProviderForModel(configuredDefault) === "gemini"
      ? configuredDefault
      : process.env.GEMINI_DEFAULT_MODEL || "gemini-helium";
  }
  if (provider === "openai") {
    return resolveProviderForModel(configuredDefault) === "openai"
      ? configuredDefault
      : process.env.OPENAI_DEFAULT_MODEL || "gpt-4.1-mini";
  }
  return process.env.CUSTOM_AI_DEFAULT_MODEL || "deepseek/deepseek-chat";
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
    return (inputTokens * 0.4 + outputTokens * 1.6) / 1_000_000;
  }
  if (provider === "custom") {
    return (inputTokens * 0.3 + outputTokens * 1.2) / 1_000_000;
  }
  return (inputTokens * 0.1 + outputTokens * 0.4) / 1_000_000;
}

export { AVAILABLE_MODELS };
