import { GoogleGenAI } from "@google/genai";
import type { SearchSource } from "@/lib/types";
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

function getGeminiClient(apiVersion?: "v1" | "v1beta"): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { httpOptions: { apiVersion } } : {}),
  });
}

function buildConversationPrompt(options: StreamChatOptions): string {
  const history = options.messages.slice(-16);
  if (history.length <= 1) {
    return history[0]?.content ?? "";
  }
  const prior = history
    .slice(0, -1)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n");
  const latest = history[history.length - 1]?.content ?? "";
  return `Conversation so far:\n${prior}\n\nLatest user message:\n${latest}`;
}

function extractSourcesFromInteraction(interaction: Record<string, unknown>): SearchSource[] {
  const sources: SearchSource[] = [];
  const seen = new Set<string>();
  const steps = (interaction.steps as Array<Record<string, unknown>>) || [];

  for (const step of steps) {
    if (step.type === "google_search_result") {
      const results =
        (step.result as Array<Record<string, unknown>>) ||
        (step.results as Array<Record<string, unknown>>) ||
        [];
      for (const item of results) {
        const url = String(item.url || item.uri || "");
        if (url && !seen.has(url)) {
          seen.add(url);
          sources.push({
            title: String(item.title || new URL(url).hostname),
            url,
            snippet: item.snippet ? String(item.snippet) : undefined,
          });
        }
      }
    }
    const content = (step.content as Array<Record<string, unknown>>) || [];
    for (const part of content) {
      const annotations = (part.annotations as Array<Record<string, unknown>>) || [];
      for (const ann of annotations) {
        const url = String(ann.url || ann.uri || "");
        if (url && !seen.has(url)) {
          seen.add(url);
          sources.push({
            title: String(ann.title || url),
            url,
          });
        }
      }
    }
  }
  return sources;
}

export const geminiProvider: AIProvider = {
  name: "gemini",

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY);
  },

  async *streamChat(options: StreamChatOptions): AsyncGenerator<StreamChunk> {
    const client = getGeminiClient();
    const model = options.model || process.env.GEMINI_DEFAULT_MODEL || "gemini-helium";
    const promptText = buildConversationPrompt(options);

    const inputPayload: unknown = options.imageBase64
      ? [
          {
            type: "image",
            data: options.imageBase64,
            mime_type: options.imageMimeType || "image/png",
          },
          { type: "text", text: promptText },
        ]
      : promptText;

    const params: Record<string, unknown> = {
      model,
      input: inputPayload,
      stream: true,
    };

    if (options.systemInstruction) {
      params.system_instruction = options.systemInstruction;
    }
    if (options.enableSearch) {
      params.tools = [{ type: "google_search" }];
    }

    const stream = await (
      client.interactions.create.bind(client.interactions) as unknown as (
        p: Record<string, unknown>
      ) => Promise<AsyncIterable<Record<string, unknown>>>
    )(params);

    const collectedSources: SearchSource[] = [];
    const seenUrls = new Set<string>();

    for await (const event of stream) {
      const eventType = event.event_type as string;
      if (eventType === "step.delta") {
        const delta = event.delta as { type?: string; text?: string } | undefined;
        if (delta?.type === "text" && delta.text) {
          yield { text: delta.text };
        }
      } else if (eventType === "step.start" || eventType === "step.stop") {
        const step = event.step as Record<string, unknown> | undefined;
        if (step?.type === "google_search_result") {
          const results =
            (step.result as Array<Record<string, unknown>>) ||
            (step.results as Array<Record<string, unknown>>) ||
            [];
          for (const item of results) {
            const url = String(item.url || item.uri || "");
            if (url && !seenUrls.has(url)) {
              seenUrls.add(url);
              collectedSources.push({
                title: String(item.title || url),
                url,
                snippet: item.snippet ? String(item.snippet) : undefined,
              });
            }
          }
        }
      } else if (eventType === "interaction.completed") {
        const interaction = (event.interaction as Record<string, unknown>) || {};
        const finalSources = extractSourcesFromInteraction(interaction);
        for (const s of finalSources) {
          if (!seenUrls.has(s.url)) {
            seenUrls.add(s.url);
            collectedSources.push(s);
          }
        }
        const usage = interaction.usage as
          | { input_tokens?: number; output_tokens?: number; total_tokens?: number }
          | undefined;
        yield {
          sources: collectedSources.length > 0 ? collectedSources : undefined,
          usage: {
            inputTokens: usage?.input_tokens ?? 0,
            outputTokens: usage?.output_tokens ?? Math.max(0, (usage?.total_tokens ?? 0) - (usage?.input_tokens ?? 0)),
          },
        };
      }
    }
  },

  async generateImage(options: ImageGenOptions): Promise<ImageGenResult> {
    const client = getGeminiClient();
    const model = process.env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-2.1";
    const styledPrompt = options.style
      ? `${options.prompt}. Style: ${options.style}. High quality, crisp details.`
      : options.prompt;

    const inputPayload: unknown = options.baseImageBase64
      ? [
          {
            type: "image",
            data: options.baseImageBase64,
            mime_type: options.baseImageMimeType || "image/png",
          },
          { type: "text", text: styledPrompt },
        ]
      : styledPrompt;

    const createFn = client.interactions.create.bind(
      client.interactions
    ) as unknown as (p: Record<string, unknown>) => Promise<Record<string, unknown>>;

    const interaction = await createFn({
      model,
      input: inputPayload,
      response_modalities: ["text", "image"],
      response_format: {
        type: "image",
        aspect_ratio: options.aspectRatio || "1:1",
        image_size: "1K",
      },
    });

    const outImg = interaction.output_image as
      | { data?: string; mime_type?: string }
      | undefined;

    if (!outImg?.data) {
      throw new Error("Gemini did not return an image. Please try a different prompt.");
    }

    return {
      imageBase64: outImg.data,
      mimeType: outImg.mime_type || "image/png",
      caption: (interaction.output_text as string) || "",
      model,
      provider: "gemini",
    };
  },

  async textToSpeech(options: TTSOptions): Promise<TTSResult> {
    const client = getGeminiClient();
    const model = "gemini-3.8-flash-lite-tts";
    const createFn = client.interactions.create.bind(
      client.interactions
    ) as unknown as (p: Record<string, unknown>) => Promise<Record<string, unknown>>;

    const interaction = await createFn({
      model,
      input: options.text.slice(0, 2000),
      response_modalities: ["audio"],
      generation_config: {
        speech_config: {
          voice_config: {
            prebuilt_voice_config: { voice_name: options.voice || "Fola" },
          },
        },
      },
    });

    const outAudio = interaction.output_audio as
      | { data?: string; mime_type?: string }
      | undefined;
    if (!outAudio?.data) {
      throw new Error("TTS failed to return audio.");
    }

    return {
      audioBase64: outAudio.data,
      mimeType: outAudio.mime_type || "audio/wav",
      model,
      provider: "gemini",
    };
  },

  async speechToText(options: STTOptions): Promise<STTResult> {
    const client = getGeminiClient("v1beta");
    const model = "gemini-transcribe-1";
    const createFn = client.interactions.create.bind(
      client.interactions
    ) as unknown as (p: Record<string, unknown>) => Promise<Record<string, unknown>>;

    const langMap: Record<string, string[]> = {
      en: ["en-IN", "en-US"],
      te: ["te-IN"],
      hi: ["hi-IN"],
    };

    const interaction = await createFn({
      model,
      input: [
        {
          type: "audio",
          data: options.audioBase64,
          mime_type: options.mimeType || "audio/webm",
        },
      ],
      generation_config: {
        transcription_config: {
          mode: "smart",
          ...(options.language && langMap[options.language]
            ? { language_codes: langMap[options.language] }
            : {}),
        },
      },
    });

    return {
      text: (interaction.output_text as string) || "",
      model,
      provider: "gemini",
    };
  },
};
