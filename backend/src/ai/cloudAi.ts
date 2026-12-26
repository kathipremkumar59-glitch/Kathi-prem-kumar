import OpenAI from "openai";
import { env } from "../config/env.js";
import { diaryLogger } from "../core/logger.js";

export interface CloudAiInput {
  prompt: string;
  model?: string;
  systemInstruction?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  baseUrlOverride?: string;
  apiKeyOverride?: string;
}

/**
 * Generic Cloud AI Connector
 * Supports OpenRouter, Azure OpenAI, Vertex AI OpenAI-compat, Groq, Together, Ollama, and custom vLLM servers.
 */
export const cloudAiService = {
  isConfigured(baseUrlOverride?: string, apiKeyOverride?: string): boolean {
    const base = baseUrlOverride || env.cloudAiBaseUrl;
    const key = apiKeyOverride || env.cloudAiApiKey;
    return Boolean(base && key);
  },

  async chat(input: CloudAiInput) {
    const baseURL = input.baseUrlOverride || env.cloudAiBaseUrl;
    const apiKey = input.apiKeyOverride || env.cloudAiApiKey;
    if (!baseURL || !apiKey) {
      throw new Error("CLOUD_AI_BASE_URL and CLOUD_AI_API_KEY must be configured");
    }
    const model = input.model || env.cloudAiDefaultModel || "openai/gpt-4o-mini";
    const client = new OpenAI({ baseURL, apiKey });

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
    if (input.systemInstruction) {
      messages.push({ role: "system", content: input.systemInstruction });
    }
    for (const h of input.history || []) {
      messages.push({ role: h.role, content: h.content });
    }
    messages.push({ role: "user", content: input.prompt });

    diaryLogger.info("CloudAI", `Calling custom Cloud AI endpoint (${model})`, { baseURL });
    const resp = await client.chat.completions.create({ model, messages });
    return {
      text: resp.choices[0]?.message?.content || "",
      model: resp.model || model,
      usageTokens: resp.usage?.total_tokens,
    };
  },
};
