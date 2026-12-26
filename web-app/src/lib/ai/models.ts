import type { AIProviderName } from "@/lib/types";

export const AVAILABLE_MODELS: {
  id: string;
  label: string;
  provider: AIProviderName;
}[] = [
  { id: "gemini-helium", label: "Gemini Helium (Fast)", provider: "gemini" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon (Frontier)", provider: "gemini" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon (Coding)", provider: "gemini" },
  { id: "gpt-4o-mini", label: "GPT-4o Mini", provider: "openai" },
  { id: "gpt-4o", label: "GPT-4o", provider: "openai" },
];
