import type { AIProviderName, SearchSource } from "@/lib/types";

export interface ChatTurn {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface StreamChatOptions {
  messages: ChatTurn[];
  systemInstruction?: string;
  model?: string;
  enableSearch?: boolean;
  imageBase64?: string;
  imageMimeType?: string;
}

export interface StreamChunk {
  text?: string;
  sources?: SearchSource[];
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };
}

export interface ImageGenOptions {
  prompt: string;
  style?: string;
  aspectRatio?: string;
  baseImageBase64?: string;
  baseImageMimeType?: string;
}

export interface ImageGenResult {
  imageBase64: string;
  mimeType: string;
  caption?: string;
  model: string;
  provider: AIProviderName;
}

export interface TTSOptions {
  text: string;
  language?: string;
  voice?: string;
}

export interface TTSResult {
  audioBase64: string;
  mimeType: string;
  model: string;
  provider: AIProviderName;
}

export interface STTOptions {
  audioBase64: string;
  mimeType: string;
  language?: string;
}

export interface STTResult {
  text: string;
  model: string;
  provider: AIProviderName;
}

export interface AIProvider {
  readonly name: AIProviderName;
  isConfigured(): boolean;
  streamChat(options: StreamChatOptions): AsyncGenerator<StreamChunk>;
  generateImage(options: ImageGenOptions): Promise<ImageGenResult>;
  textToSpeech(options: TTSOptions): Promise<TTSResult>;
  speechToText(options: STTOptions): Promise<STTResult>;
}
