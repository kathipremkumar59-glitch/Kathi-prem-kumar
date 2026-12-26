import OpenAI from "openai";
import type {
  AIProvider,
  ImageGenOptions,
  ImageGenResult,
  STTOptions,
  STTResult,
  StreamChatOptions,
  StreamChunk,
  TTSOptions,
  TTSResult,
} from "./types";

function createOpenAIClient(custom = false): OpenAI {
  const apiKey = custom
    ? process.env.CUSTOM_AI_API_KEY
    : process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      custom
        ? "CUSTOM_AI_API_KEY is not configured on the server."
        : "OPENAI_API_KEY is not configured on the server."
    );
  }
  return new OpenAI({
    apiKey,
    ...(custom && process.env.CUSTOM_AI_BASE_URL
      ? { baseURL: process.env.CUSTOM_AI_BASE_URL }
      : {}),
  });
}

function buildOpenAIProvider(isCustom: boolean): AIProvider {
  const providerName = isCustom ? "custom" : "openai";

  return {
    name: providerName,

    isConfigured(): boolean {
      return isCustom
        ? Boolean(process.env.CUSTOM_AI_API_KEY && process.env.CUSTOM_AI_BASE_URL)
        : Boolean(process.env.OPENAI_API_KEY);
    },

    async *streamChat(options: StreamChatOptions): AsyncGenerator<StreamChunk> {
      const client = createOpenAIClient(isCustom);
      const model =
        options.model ||
        (isCustom
          ? process.env.CUSTOM_AI_DEFAULT_MODEL || "gpt-4o-mini"
          : process.env.OPENAI_DEFAULT_MODEL || "gpt-4o-mini");

      const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
      if (options.systemInstruction) {
        messages.push({ role: "system", content: options.systemInstruction });
      }
      for (let i = 0; i < options.messages.length; i++) {
        const m = options.messages[i];
        const isLastUser =
          i === options.messages.length - 1 &&
          m.role === "user" &&
          Boolean(options.imageBase64);
        if (isLastUser && options.imageBase64) {
          messages.push({
            role: "user",
            content: [
              { type: "text", text: m.content },
              {
                type: "image_url",
                image_url: {
                  url: `data:${options.imageMimeType || "image/png"};base64,${options.imageBase64}`,
                },
              },
            ],
          });
        } else {
          messages.push({ role: m.role, content: m.content });
        }
      }

      const stream = await client.chat.completions.create({
        model,
        messages,
        stream: true,
        stream_options: { include_usage: true },
      });

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) {
          yield { text: delta };
        }
        if (chunk.usage) {
          yield {
            usage: {
              inputTokens: chunk.usage.prompt_tokens ?? 0,
              outputTokens: chunk.usage.completion_tokens ?? 0,
            },
          };
        }
      }
    },

    async generateImage(options: ImageGenOptions): Promise<ImageGenResult> {
      const client = createOpenAIClient(isCustom);
      const model = "gpt-image-1";
      const sizeMap: Record<string, "1024x1024" | "1536x1024" | "1024x1536"> = {
        "1:1": "1024x1024",
        "16:9": "1536x1024",
        "4:3": "1536x1024",
        "9:16": "1024x1536",
        "3:4": "1024x1536",
      };
      const styledPrompt = options.style
        ? `${options.prompt}. Style: ${options.style}.`
        : options.prompt;

      const res = await client.images.generate({
        model,
        prompt: styledPrompt,
        size: sizeMap[options.aspectRatio || "1:1"] || "1024x1024",
        n: 1,
      });

      const b64 = res.data?.[0]?.b64_json;
      if (!b64) {
        throw new Error("OpenAI did not return image data.");
      }

      return {
        imageBase64: b64,
        mimeType: "image/png",
        model,
        provider: providerName,
      };
    },

    async textToSpeech(options: TTSOptions): Promise<TTSResult> {
      const client = createOpenAIClient(isCustom);
      const model = "tts-1";
      const res = await client.audio.speech.create({
        model,
        voice: "alloy",
        input: options.text.slice(0, 2000),
      });
      const buf = Buffer.from(await res.arrayBuffer());
      return {
        audioBase64: buf.toString("base64"),
        mimeType: "audio/mpeg",
        model,
        provider: providerName,
      };
    },

    async speechToText(options: STTOptions): Promise<STTResult> {
      const client = createOpenAIClient(isCustom);
      const model = "whisper-1";
      const buf = Buffer.from(options.audioBase64, "base64");
      const file = new File([buf], "audio.webm", {
        type: options.mimeType || "audio/webm",
      });
      const res = await client.audio.transcriptions.create({
        model,
        file,
      });
      return {
        text: res.text,
        model,
        provider: providerName,
      };
    },
  };
}

export const openaiProvider: AIProvider = buildOpenAIProvider(false);
export const customProvider: AIProvider = buildOpenAIProvider(true);
