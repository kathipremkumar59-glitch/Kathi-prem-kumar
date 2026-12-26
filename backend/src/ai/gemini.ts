import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";
import { diaryLogger } from "../core/logger.js";

export interface GeminiChatInput {
  prompt: string;
  model?: string;
  systemInstruction?: string;
  previousInteractionId?: string;
  imageBase64?: string;
  imageMimeType?: string;
  enableSearch?: boolean;
  thinkingLevel?: "minimal" | "low" | "medium" | "high";
  apiKeyOverride?: string;
}

export interface GeminiChatResult {
  text: string;
  model: string;
  interactionId?: string;
  usageTokens?: number;
}

function createClient(apiKeyOverride?: string, apiVersion?: "v1" | "v1beta") {
  const apiKey = apiKeyOverride || env.geminiApiKey;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in .env or request headers");
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { httpOptions: { apiVersion } } : {}),
  });
}

export const geminiModels = [
  { id: "gemini-helium", label: "Gemini Helium (Fast Default)", capability: "chat,vision,search" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon (Frontier Fast)", capability: "chat,vision,reasoning,search" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon (Deep Coding & Reasoning)", capability: "chat,vision,coding,reasoning" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (Ultra Fast)", capability: "chat,high-throughput" },
  { id: "gemma-4-31b-it", label: "Gemma 4 31B (Open Weights)", capability: "chat,coding" },
  { id: "gemini-nano-banana-2.1", label: "Nano Banana 2.1 (Image Gen & Edit)", capability: "image-gen" },
  { id: "gemini-3.8-flash-lite-tts", label: "Gemini 3.8 Flash-Lite TTS (Voice)", capability: "tts" },
  { id: "gemini-transcribe-1", label: "Gemini Transcribe 1 (Speech to Text)", capability: "stt" },
];

export const geminiService = {
  isConfigured(overrideKey?: string): boolean {
    return Boolean(overrideKey || env.geminiApiKey);
  },

  async chat(input: GeminiChatInput): Promise<GeminiChatResult> {
    const client = createClient(input.apiKeyOverride);
    const model = input.model || env.geminiDefaultModel || "gemini-helium";

    const contentInput: unknown = input.imageBase64
      ? [
          {
            type: "image",
            data: input.imageBase64,
            mime_type: input.imageMimeType || "image/jpeg",
          },
          { type: "text", text: input.prompt },
        ]
      : input.prompt;

    const params: Record<string, unknown> = {
      model,
      input: contentInput,
    };

    if (input.systemInstruction) {
      params.system_instruction = input.systemInstruction;
    }
    if (input.previousInteractionId) {
      params.previous_interaction_id = input.previousInteractionId;
    }
    if (input.enableSearch) {
      params.tools = [{ type: "google_search" }];
    }
    if (input.thinkingLevel) {
      params.generation_config = { thinking_level: input.thinkingLevel };
    }

    diaryLogger.info("GeminiAI", `Calling Gemini Interactions API (${model})`, {
      hasImage: Boolean(input.imageBase64),
      enableSearch: Boolean(input.enableSearch),
    });

    const interaction = (await (client.interactions.create as unknown as (p: Record<string, unknown>) => Promise<Record<string, unknown>>)(params));
    const outputText =
      (interaction.output_text as string | null) ||
      "Gemini completed the interaction with no text output.";
    const usage = interaction.usage as { total_tokens?: number } | undefined;

    return {
      text: outputText,
      model,
      interactionId: interaction.id as string | undefined,
      usageTokens: usage?.total_tokens,
    };
  },

  async *streamChat(input: GeminiChatInput): AsyncGenerator<{ delta: string; interactionId?: string }> {
    const client = createClient(input.apiKeyOverride);
    const model = input.model || env.geminiDefaultModel || "gemini-helium";

    const params: Record<string, unknown> = {
      model,
      input: input.prompt,
      stream: true,
    };
    if (input.systemInstruction) {
      params.system_instruction = input.systemInstruction;
    }
    if (input.previousInteractionId) {
      params.previous_interaction_id = input.previousInteractionId;
    }
    if (input.enableSearch) {
      params.tools = [{ type: "google_search" }];
    }

    const stream = await (client.interactions.create as unknown as (p: Record<string, unknown>) => Promise<AsyncIterable<Record<string, unknown>>>)(params);
    for await (const event of stream) {
      if (event.event_type === "step.delta") {
        const delta = event.delta as { type?: string; text?: string } | undefined;
        if (delta?.type === "text" && delta.text) {
          yield { delta: delta.text };
        }
      } else if (event.event_type === "interaction.completed") {
        const inter = event.interaction as { id?: string } | undefined;
        if (inter?.id) {
          yield { delta: "", interactionId: inter.id };
        }
      }
    }
  },

  async generateImage(prompt: string, aspectRatio = "1:1", apiKeyOverride?: string) {
    const client = createClient(apiKeyOverride);
    const model = "gemini-nano-banana-2.1";
    diaryLogger.info("GeminiAI", `Generating image with ${model}`, { aspectRatio });

    const interaction = await (client.interactions.create as unknown as (p: Record<string, unknown>) => Promise<Record<string, unknown>>)({
      model,
      input: prompt,
      response_modalities: ["text", "image"],
      response_format: {
        type: "image",
        aspect_ratio: aspectRatio,
        image_size: "1K",
      },
    });

    const outImg = interaction.output_image as { data?: string; mime_type?: string } | undefined;
    return {
      model,
      caption: (interaction.output_text as string) || "",
      imageBase64: outImg?.data || "",
      mimeType: outImg?.mime_type || "image/png",
    };
  },

  async textToSpeech(text: string, voice = "Fola", apiKeyOverride?: string) {
    const client = createClient(apiKeyOverride);
    const model = "gemini-3.8-flash-tts";
    diaryLogger.info("GeminiAI", `Synthesizing speech with ${model}`, { voice });

    const interaction = await (client.interactions.create as unknown as (p: Record<string, unknown>) => Promise<Record<string, unknown>>)({
      model,
      input: text,
      response_modalities: ["audio"],
      generation_config: {
        speech_config: {
          voice_config: { prebuilt_voice_config: { voice_name: voice } },
        },
      },
    });

    const outAudio = interaction.output_audio as { data?: string; mime_type?: string } | undefined;
    return {
      model,
      audioBase64: outAudio?.data || "",
      mimeType: outAudio?.mime_type || "audio/wav",
    };
  },
};
