import { Router, type Request, type Response } from "express";
import { aiOrchestrator, type ProviderChoice } from "../ai/orchestrator.js";
import { geminiService } from "../ai/gemini.js";
import { openaiService } from "../ai/openai.js";
import { diaryLogger } from "../core/logger.js";
import { db } from "../store/database.js";

export const aiRouter = Router();

function extractOverrides(req: Request) {
  return {
    geminiApiKey: req.header("x-gemini-api-key") || undefined,
    openaiApiKey: req.header("x-openai-api-key") || undefined,
    cloudBaseUrl: req.header("x-cloud-base-url") || undefined,
    cloudApiKey: req.header("x-cloud-api-key") || undefined,
  };
}

aiRouter.get("/providers", (_req: Request, res: Response) => {
  res.json(aiOrchestrator.getCatalog());
});

aiRouter.get("/history", (_req: Request, res: Response) => {
  res.json({ messages: db.getState().messages });
});

aiRouter.delete("/history", (_req: Request, res: Response) => {
  db.clearMessages();
  diaryLogger.info("AIRoutes", "Cleared conversation history");
  res.json({ ok: true });
});

aiRouter.post("/chat", async (req: Request, res: Response) => {
  try {
    const {
      prompt,
      provider,
      model,
      systemInstruction,
      previousInteractionId,
      imageBase64,
      imageMimeType,
      enableSearch,
      thinkingLevel,
    } = req.body || {};

    if (!prompt || typeof prompt !== "string") {
      res.status(400).json({ error: "Field 'prompt' (string) is required." });
      return;
    }

    const result = await aiOrchestrator.chat({
      prompt,
      provider: provider as ProviderChoice,
      model,
      systemInstruction,
      previousInteractionId,
      imageBase64,
      imageMimeType,
      enableSearch: Boolean(enableSearch),
      thinkingLevel,
      overrides: extractOverrides(req),
    });
    res.json(result);
  } catch (err) {
    diaryLogger.error("AIRoutes", "Chat endpoint failed", { error: String(err) });
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

aiRouter.post("/stream", async (req: Request, res: Response) => {
  const { prompt, provider = "gemini", model, systemInstruction, enableSearch } = req.body || {};
  if (!prompt || typeof prompt !== "string") {
    res.status(400).json({ error: "Field 'prompt' (string) is required." });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const overrides = extractOverrides(req);
  let fullText = "";

  try {
    if (provider === "openai" && openaiService.isConfigured(overrides.openaiApiKey)) {
      for await (const chunk of openaiService.streamChat({
        prompt,
        model,
        systemInstruction,
        apiKeyOverride: overrides.openaiApiKey,
      })) {
        fullText += chunk.delta;
        res.write(`data: ${JSON.stringify({ delta: chunk.delta, provider: "openai" })}\n\n`);
      }
    } else if (geminiService.isConfigured(overrides.geminiApiKey)) {
      for await (const chunk of geminiService.streamChat({
        prompt,
        model,
        systemInstruction,
        enableSearch: Boolean(enableSearch),
        apiKeyOverride: overrides.geminiApiKey,
      })) {
        if (chunk.delta) {
          fullText += chunk.delta;
          res.write(`data: ${JSON.stringify({ delta: chunk.delta, provider: "gemini" })}\n\n`);
        }
      }
    } else {
      const fallback = await aiOrchestrator.chat({ prompt, provider, model, overrides });
      fullText = fallback.text;
      res.write(`data: ${JSON.stringify({ delta: fallback.text, provider: fallback.providerUsed })}\n\n`);
    }

    res.write(`data: ${JSON.stringify({ done: true, totalChars: fullText.length })}\n\n`);
    res.end();
  } catch (err) {
    diaryLogger.error("AIRoutes", "Stream endpoint error", { error: String(err) });
    res.write(`data: ${JSON.stringify({ error: err instanceof Error ? err.message : String(err) })}\n\n`);
    res.end();
  }
});

aiRouter.post("/image", async (req: Request, res: Response) => {
  try {
    const { prompt, provider = "gemini", aspectRatio = "1:1" } = req.body || {};
    if (!prompt) {
      res.status(400).json({ error: "Field 'prompt' is required." });
      return;
    }
    const overrides = extractOverrides(req);
    if (provider === "openai") {
      const result = await openaiService.generateImage(prompt, "1024x1024", overrides.openaiApiKey);
      res.json({ provider: "openai", ...result });
      return;
    }
    const result = await geminiService.generateImage(prompt, aspectRatio, overrides.geminiApiKey);
    res.json({ provider: "gemini", ...result });
  } catch (err) {
    diaryLogger.error("AIRoutes", "Image generation error", { error: String(err) });
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

aiRouter.post("/tts", async (req: Request, res: Response) => {
  try {
    const { text, provider = "gemini", voice } = req.body || {};
    if (!text) {
      res.status(400).json({ error: "Field 'text' is required." });
      return;
    }
    const overrides = extractOverrides(req);
    if (provider === "openai") {
      const result = await openaiService.textToSpeech(text, voice || "onyx", overrides.openaiApiKey);
      res.json({ provider: "openai", ...result });
      return;
    }
    const result = await geminiService.textToSpeech(text, voice || "Fola", overrides.geminiApiKey);
    res.json({ provider: "gemini", ...result });
  } catch (err) {
    diaryLogger.error("AIRoutes", "TTS error", { error: String(err) });
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});
