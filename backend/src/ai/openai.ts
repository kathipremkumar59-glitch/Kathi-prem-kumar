import OpenAI from "openai";
import { env } from "../config/env.js";
import { diaryLogger } from "../core/logger.js";

export interface OpenAiChatInput {
  prompt: string;
  model?: string;
  systemInstruction?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  imageBase64?: string;
  imageMimeType?: string;
  apiKeyOverride?: string;
}

export interface OpenAiChatResult {
  text: string;
  model: string;
  usageTokens?: number;
}

function createClient(apiKeyOverride?: string) {
  const apiKey = apiKeyOverride || env.openaiApiKey;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured in .env or request headers");
  }
  return new OpenAI({ apiKey });
}

export const openaiModels = [
  { id: "gpt-4.1", label: "GPT-4.1 (Flagship Coding & Reasoning)", capability: "chat,coding,vision,reasoning" },
  { id: "gpt-4.1-mini", label: "GPT-4.1 Mini (Fast & Smart)", capability: "chat,coding,vision" },
  { id: "gpt-4o", label: "GPT-4o (Flagship Multimodal)", capability: "chat,vision,reasoning" },
  { id: "gpt-4o-mini", label: "GPT-4o Mini (Fast Default)", capability: "chat,vision" },
  { id: "o4-mini", label: "OpenAI o4-mini (Next-Gen Reasoning)", capability: "reasoning,coding" },
  { id: "o3-mini", label: "OpenAI o3-mini (Math & Code Reasoning)", capability: "reasoning,coding" },
  { id: "gpt-image-1", label: "GPT Image 1 (Image Gen)", capability: "image-gen" },
  { id: "tts-1", label: "OpenAI TTS-1 (Voice)", capability: "tts" },
  { id: "whisper-1", label: "OpenAI Whisper-1 (Speech to Text)", capability: "stt" },
];

export const openaiService = {
  isConfigured(overrideKey?: string): boolean {
    return Boolean(overrideKey || env.openaiApiKey);
  },

  async chat(input: OpenAiChatInput): Promise<OpenAiChatResult> {
    const client = createClient(input.apiKeyOverride);
    const model = input.model || env.openaiDefaultModel || "gpt-4o-mini";

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
    if (input.systemInstruction) {
      messages.push({ role: "system", content: input.systemInstruction });
    }
    for (const h of input.history || []) {
      messages.push({ role: h.role, content: h.content });
    }

    if (input.imageBase64) {
      const mime = input.imageMimeType || "image/jpeg";
      messages.push({
        role: "user",
        content: [
          { type: "text", text: input.prompt },
          { type: "image_url", image_url: { url: `data:${mime};base64,${input.imageBase64}` } },
        ],
      });
    } else {
      messages.push({ role: "user", content: input.prompt });
    }

    diaryLogger.info("OpenAI", `Calling OpenAI Chat Completions (${model})`, {
      hasImage: Boolean(input.imageBase64),
    });

    const resp = await client.chat.completions.create({
      model,
      messages,
    });

    return {
      text: resp.choices[0]?.message?.content || "",
      model: resp.model || model,
      usageTokens: resp.usage?.total_tokens,
    };
  },

  async *streamChat(input: OpenAiChatInput): AsyncGenerator<{ delta: string }> {
    const client = createClient(input.apiKeyOverride);
    const model = input.model || env.openaiDefaultModel || "gpt-4o-mini";

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
    if (input.systemInstruction) {
      messages.push({ role: "system", content: input.systemInstruction });
    }
    for (const h of input.history || []) {
      messages.push({ role: h.role, content: h.content });
    }
    messages.push({ role: "user", content: input.prompt });

    const stream = await client.chat.completions.create({
      model,
      messages,
      stream: true,
    });

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        yield { delta };
      }
    }
  },

  async generateImage(prompt: string, size: "1024x1024" | "1024x1536" | "1536x1024" = "1024x1024", apiKeyOverride?: string) {
    const client = createClient(apiKeyOverride);
    const model = "gpt-image-1";
    diaryLogger.info("OpenAI", `Generating image with ${model}`, { size });

    const resp = await client.images.generate({
      model,
      prompt,
      size,
      n: 1,
    });

    const first = resp.data?.[0];
    return {
      model,
      caption: first?.revised_prompt || prompt,
      imageBase64: first?.b64_json || "",
      imageUrl: first?.url || "",
      mimeType: "image/png",
    };
  },

  async textToSpeech(text: string, voice: "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer" = "onyx", apiKeyOverride?: string) {
    const client = createClient(apiKeyOverride);
    diaryLogger.info("OpenAI", `Synthesizing speech with tts-1`, { voice });

    const mp3 = await client.audio.speech.create({
      model: "tts-1",
      voice,
      input: text,
    });
    const buffer = Buffer.from(await mp3.arrayBuffer());
    return {
      model: "tts-1",
      audioBase64: buffer.toString("base64"),
      mimeType: "audio/mpeg",
    };
  },
};
