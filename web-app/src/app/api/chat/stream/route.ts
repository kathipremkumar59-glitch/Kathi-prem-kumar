import crypto from "crypto";
import { NextResponse } from "next/server";
import { estimateCostUsd, resolveAIProvider } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import { getLanguageSystemInstruction } from "@/lib/i18n";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { checkTextSafety } from "@/lib/security/safety";
import type { ChatMode, LanguageCode, SearchSource } from "@/lib/types";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in to chat." }, { status: 401 });
  }
  if (user.is_blocked) {
    return NextResponse.json(
      { error: user.blocked_reason || "Your account is suspended." },
      { status: 403 }
    );
  }

  // Rate limit: 25 chat requests per minute per user
  const rl = checkRateLimit(`chat:${user.id}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait a few seconds." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: {
    chatId?: string;
    prompt?: string;
    regenerate?: boolean;
    enableSearch?: boolean;
    mode?: ChatMode;
    codeAction?: "write" | "explain" | "fix";
    codeLanguage?: string;
    language?: LanguageCode;
    model?: string;
    fileId?: string;
    imageBase64?: string;
    imageMimeType?: string;
    simulateFailure?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const prompt = (body.prompt || "").trim();
  if (!prompt && !body.regenerate) {
    return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
  }

  // Safety guard before deducting credits or hitting AI
  const safety = checkTextSafety(prompt);
  if (!safety.safe) {
    return NextResponse.json(
      { error: `Safety policy: ${safety.reason}` },
      { status: 400 }
    );
  }

  const settings = await db.getSettings();
  const creditCost = settings.chat_credit_cost;
  const requestId = crypto.randomUUID();

  // Atomic server-side credit balance check & deduction BEFORE AI call
  const deduction = await db.deductCredits(
    user.id,
    creditCost,
    "chat",
    body.enableSearch ? "Web search chat message" : "Chat message",
    requestId
  );

  if (!deduction.success) {
    return NextResponse.json(
      {
        error: deduction.error || "Insufficient credits. Upgrade to Pro for 2,000 monthly credits.",
        balance: deduction.balance ?? user.credits,
        required: creditCost,
      },
      { status: deduction.blocked ? 403 : 402 }
    );
  }

  // Ensure chat exists & belongs to user
  let chatId = body.chatId;
  const lang: LanguageCode = body.language || user.preferred_language || "en";
  const mode: ChatMode = body.mode || (body.enableSearch ? "search" : "chat");

  if (chatId) {
    const existing = await db.getChat(chatId, user.id);
    if (!existing) {
      await db.refundCredits(user.id, creditCost, "chat", "Refund: chat not found", requestId);
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }
  } else {
    const titleSeed = prompt.slice(0, 56) + (prompt.length > 56 ? "..." : "");
    const created = await db.createChat({
      userId: user.id,
      title: titleSeed || "New Chat",
      mode,
      model: body.model || settings.default_ai_model,
      language: lang,
    });
    chatId = created.id;
  }

  // Handle regenerate vs new user message
  if (body.regenerate) {
    await db.deleteLastAssistantMessage(chatId, user.id);
  } else {
    await db.addMessage({
      chatId,
      userId: user.id,
      role: "user",
      content: prompt,
    });
  }

  const history = await db.listMessages(chatId, user.id);
  const turns = history.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  // Optional uploaded file context
  let fileContext = "";
  if (body.fileId) {
    const uploaded = await db.getFile(body.fileId, user.id);
    if (uploaded?.extracted_text) {
      fileContext = `\n\n--- ATTACHED FILE: ${uploaded.file_name} ---\n${uploaded.extracted_text.slice(0, 24000)}\n--- END FILE ---`;
    }
  }

  // Build system instruction
  const systemParts = [
    "You are Kathi AI, a helpful, accurate, and thoughtful cloud AI assistant.",
    getLanguageSystemInstruction(lang),
    "Use clean Markdown formatting with fenced code blocks specifying the language (e.g. ```typescript) when sharing code.",
  ];

  if (mode === "code" || body.codeAction) {
    const actionLabel = body.codeAction || "write";
    systemParts.push(
      `You are in Code Helper mode (${actionLabel.toUpperCase()}${body.codeLanguage ? ` in ${body.codeLanguage}` : ""}). Provide clean, production-ready code with clear explanations of edge cases and fixes.`
    );
  }
  if (body.enableSearch) {
    systemParts.push(
      "Use live Google Search results to give accurate, up-to-date answers and reference the sources clearly."
    );
  }
  if (fileContext) {
    systemParts.push(
      `Answer the user's question accurately based on the attached file content below.${fileContext}`
    );
  }

  const systemInstruction = systemParts.join("\n");
  const targetModel = body.model || settings.default_ai_model;
  const startedAt = Date.now();

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      sendEvent("meta", {
        chatId,
        credits: deduction.balance,
        deducted: creditCost,
      });

      let fullText = "";
      let sources: SearchSource[] = [];
      let inputTokens = 0;
      let outputTokens = 0;
      let providerName = settings.default_ai_provider;

      try {
        if (body.simulateFailure && process.env.NODE_ENV !== "production") {
          throw new Error("Simulated AI provider outage for refund verification");
        }

        const resolved = await resolveAIProvider({
          requestedModel: targetModel,
        });
        const provider = resolved.provider;
        providerName = provider.name;
        const effectiveModel = resolved.model;

        for await (const chunk of provider.streamChat({
          messages: turns,
          systemInstruction,
          model: effectiveModel,
          enableSearch: Boolean(body.enableSearch),
          imageBase64: body.imageBase64,
          imageMimeType: body.imageMimeType,
        })) {
          if (chunk.text) {
            fullText += chunk.text;
            sendEvent("delta", { text: chunk.text });
          }
          if (chunk.sources && chunk.sources.length > 0) {
            sources = chunk.sources;
            sendEvent("sources", { sources });
          }
          if (chunk.usage) {
            inputTokens = chunk.usage.inputTokens;
            outputTokens = chunk.usage.outputTokens;
          }
        }

        if (!fullText.trim()) {
          throw new Error("Empty response from AI provider.");
        }

        const savedMsg = await db.addMessage({
          chatId: chatId!,
          userId: user.id,
          role: "assistant",
          content: fullText,
          sources,
          provider: providerName,
          model: targetModel,
          tokensUsed: inputTokens + outputTokens,
        });

        await db.logApiUsage({
          user_id: user.id,
          provider: providerName,
          model: targetModel,
          feature: body.enableSearch ? "search" : mode,
          input_tokens: inputTokens,
          output_tokens: outputTokens,
          estimated_cost_usd: estimateCostUsd(
            providerName,
            mode,
            inputTokens,
            outputTokens
          ),
          status: "success",
          latency_ms: Date.now() - startedAt,
        });

        sendEvent("done", {
          message: savedMsg,
          credits: deduction.balance,
        });
      } catch (err) {
        // Automatic credit refund on failure!
        const refund = await db.refundCredits(
          user.id,
          creditCost,
          "chat",
          `Automatic refund: ${err instanceof Error ? err.message : "AI error"}`,
          requestId
        );

        await db.logApiUsage({
          user_id: user.id,
          provider: providerName,
          model: targetModel,
          feature: mode,
          input_tokens: 0,
          output_tokens: 0,
          estimated_cost_usd: 0,
          status: "failed",
          latency_ms: Date.now() - startedAt,
        });

        sendEvent("error", {
          error: err instanceof Error ? err.message : "AI request failed",
          refunded: creditCost,
          credits: refund.balance,
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
