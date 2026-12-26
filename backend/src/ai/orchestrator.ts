import { geminiService, geminiModels } from "./gemini.js";
import { openaiService, openaiModels } from "./openai.js";
import { cloudAiService, cloudAiModels } from "./cloudAi.js";
import { diaryLogger } from "../core/logger.js";
import { db } from "../store/database.js";

export type ProviderChoice = "auto" | "gemini" | "openai" | "cloud";

export interface UnifiedChatRequest {
  prompt: string;
  provider?: ProviderChoice;
  model?: string;
  systemInstruction?: string;
  previousInteractionId?: string;
  imageBase64?: string;
  imageMimeType?: string;
  enableSearch?: boolean;
  thinkingLevel?: "minimal" | "low" | "medium" | "high";
  overrides?: {
    geminiApiKey?: string;
    openaiApiKey?: string;
    cloudBaseUrl?: string;
    cloudApiKey?: string;
  };
}

export interface UnifiedChatResponse {
  text: string;
  providerUsed: string;
  modelUsed: string;
  latencyMs: number;
  interactionId?: string;
  usageTokens?: number;
  failoverChain: string[];
}

/**
 * Kathi AI v3.0 Cloud AI Orchestrator
 * Automatically routes across Gemini AI, OpenAI, and Cloud AI with zero-downtime failover.
 */
export const aiOrchestrator = {
  getCatalog() {
    return {
      providers: [
        {
          id: "auto",
          name: "Cloud AI Auto-Orchestrator (Failover)",
          configured:
            geminiService.isConfigured() || openaiService.isConfigured() || cloudAiService.isConfigured(),
        },
        {
          id: "gemini",
          name: "Google Gemini AI",
          configured: geminiService.isConfigured(),
          models: geminiModels,
        },
        {
          id: "openai",
          name: "OpenAI",
          configured: openaiService.isConfigured(),
          models: openaiModels,
        },
        {
          id: "cloud",
          name: "Custom Cloud AI (OpenRouter / Groq / DeepSeek / Claude / Llama)",
          configured: cloudAiService.isConfigured(),
          models: cloudAiModels,
        },
      ],
    };
  },

  async chat(req: UnifiedChatRequest): Promise<UnifiedChatResponse> {
    const start = performance.now();
    const state = db.getState();
    const systemInstruction = req.systemInstruction || state.preferences.systemPrompt;
    const history = state.messages
      .slice(-10)
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

    const choice: ProviderChoice = req.provider || "auto";
    const order: Array<"gemini" | "openai" | "cloud"> =
      choice === "auto"
        ? ["gemini", "openai", "cloud"]
        : choice === "gemini"
        ? ["gemini", "openai", "cloud"]
        : choice === "openai"
        ? ["openai", "gemini", "cloud"]
        : ["cloud", "gemini", "openai"];

    const failoverChain: string[] = [];
    const errors: string[] = [];

    for (const target of order) {
      if (target === "gemini" && geminiService.isConfigured(req.overrides?.geminiApiKey)) {
        try {
          failoverChain.push("gemini");
          const res = await geminiService.chat({
            prompt: req.prompt,
            model: choice === "gemini" ? req.model : undefined,
            systemInstruction,
            previousInteractionId: req.previousInteractionId,
            imageBase64: req.imageBase64,
            imageMimeType: req.imageMimeType,
            enableSearch: req.enableSearch,
            thinkingLevel: req.thinkingLevel,
            apiKeyOverride: req.overrides?.geminiApiKey,
          });
          const latencyMs = Math.round(performance.now() - start);
          this.persistTurn(req.prompt, res.text, "gemini", res.model, latencyMs);
          return {
            text: res.text,
            providerUsed: "gemini",
            modelUsed: res.model,
            latencyMs,
            interactionId: res.interactionId,
            usageTokens: res.usageTokens,
            failoverChain,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`gemini: ${msg}`);
          diaryLogger.warn("AIOrchestrator", "Gemini provider failed, attempting failover", { error: msg });
        }
      }

      if (target === "openai" && openaiService.isConfigured(req.overrides?.openaiApiKey)) {
        try {
          failoverChain.push("openai");
          const res = await openaiService.chat({
            prompt: req.prompt,
            model: choice === "openai" ? req.model : undefined,
            systemInstruction,
            history,
            imageBase64: req.imageBase64,
            imageMimeType: req.imageMimeType,
            apiKeyOverride: req.overrides?.openaiApiKey,
          });
          const latencyMs = Math.round(performance.now() - start);
          this.persistTurn(req.prompt, res.text, "openai", res.model, latencyMs);
          return {
            text: res.text,
            providerUsed: "openai",
            modelUsed: res.model,
            latencyMs,
            usageTokens: res.usageTokens,
            failoverChain,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`openai: ${msg}`);
          diaryLogger.warn("AIOrchestrator", "OpenAI provider failed, attempting failover", { error: msg });
        }
      }

      if (target === "cloud" && cloudAiService.isConfigured(req.overrides?.cloudBaseUrl, req.overrides?.cloudApiKey)) {
        try {
          failoverChain.push("cloud");
          const res = await cloudAiService.chat({
            prompt: req.prompt,
            model: choice === "cloud" ? req.model : undefined,
            systemInstruction,
            history,
            baseUrlOverride: req.overrides?.cloudBaseUrl,
            apiKeyOverride: req.overrides?.cloudApiKey,
          });
          const latencyMs = Math.round(performance.now() - start);
          this.persistTurn(req.prompt, res.text, "cloud", res.model, latencyMs);
          return {
            text: res.text,
            providerUsed: "cloud",
            modelUsed: res.model,
            latencyMs,
            usageTokens: res.usageTokens,
            failoverChain,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`cloud: ${msg}`);
          diaryLogger.warn("AIOrchestrator", "Cloud AI provider failed", { error: msg });
        }
      }
    }

    // Resilient local diagnostic response when no cloud API keys are set yet
    const latencyMs = Math.round(performance.now() - start);
    const fallbackText =
      errors.length > 0
        ? `Kathi AI Failover Notice: Configured providers returned errors (${errors.join(" | ")}). Check the Diary Logs panel for exact timestamps and line traces.`
        : `Kathi AI v2.0 (Jarvis X2) is online with all 5 System Design Safeguards active! To enable live Gemini AI, OpenAI, or Cloud AI responses, add your API keys to .env (Pillar 5) or enter them in the Settings Vault.\n\nEcho received: "${req.prompt}"`;

    this.persistTurn(req.prompt, fallbackText, "local-shield", "kathi-v2-diagnostic", latencyMs);
    return {
      text: fallbackText,
      providerUsed: "local-shield",
      modelUsed: "kathi-v2-diagnostic",
      latencyMs,
      failoverChain: [...failoverChain, "local-shield"],
    };
  },

  persistTurn(prompt: string, reply: string, provider: string, model: string, latencyMs: number) {
    db.addMessage({ role: "user", content: prompt, provider, model });
    db.addMessage({ role: "assistant", content: reply, provider, model, latencyMs });
  },
};
