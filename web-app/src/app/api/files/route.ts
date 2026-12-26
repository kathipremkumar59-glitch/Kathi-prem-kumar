import crypto from "crypto";
import { NextResponse } from "next/server";
import { estimateCostUsd, getActiveAIProvider } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import { extractFileContent } from "@/lib/files/extract";
import { getLanguageSystemInstruction } from "@/lib/i18n";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { LanguageCode } from "@/lib/types";

export const maxDuration = 60;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const files = await db.listFiles(user.id);
  return NextResponse.json({ files });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (user.is_blocked) {
    return NextResponse.json(
      { error: user.blocked_reason || "Account is suspended." },
      { status: 403 }
    );
  }

  const rl = checkRateLimit(`file:${user.id}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many file uploads. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
  }

  // Max 15 MB
  if (file.size > 15 * 1024 * 1024) {
    return NextResponse.json(
      { error: "File exceeds 15 MB limit." },
      { status: 400 }
    );
  }

  const question = String(formData.get("question") || "").trim();
  const lang = (String(formData.get("language") || user.preferred_language || "en") as LanguageCode);

  const settings = await db.getSettings();
  const cost = settings.file_credit_cost;
  const requestId = crypto.randomUUID();

  const deduction = await db.deductCredits(
    user.id,
    cost,
    "file_analysis",
    `Analyze file: ${file.name.slice(0, 60)}`,
    requestId
  );

  if (!deduction.success) {
    return NextResponse.json(
      {
        error: deduction.error || "Insufficient credits for file analysis.",
        balance: deduction.balance ?? user.credits,
        required: cost,
      },
      { status: deduction.blocked ? 403 : 402 }
    );
  }

  const startedAt = Date.now();
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  try {
    const extracted = await extractFileContent(
      buffer,
      file.name,
      file.type || "application/octet-stream"
    );

    // Optional upload to Supabase private storage
    let storagePath: string | null = null;
    const admin = getSupabaseAdminClient();
    if (admin) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const targetPath = `${user.id}/${requestId}_${safeName}`;
      const { error: upErr } = await admin.storage
        .from("kathi-files")
        .upload(targetPath, buffer, {
          contentType: file.type || "application/octet-stream",
        });
      if (!upErr) storagePath = targetPath;
    }

    const prompt = question
      ? `Analyze the uploaded file "${file.name}" and answer this question:\n${question}\n\n${extracted.isImage ? "" : `File content:\n${extracted.extractedText.slice(0, 28000)}`}`
      : `Provide a clear, structured summary with key takeaways, important numbers/dates, and action items for the uploaded file "${file.name}".\n\n${extracted.isImage ? "" : `File content:\n${extracted.extractedText.slice(0, 28000)}`}`;

    let summaryText = "";
    let inputTokens = 0;
    let outputTokens = 0;
    const provider = await getActiveAIProvider();

    for await (const chunk of provider.streamChat({
      messages: [{ role: "user", content: prompt }],
      systemInstruction: `You are Kathi AI Document Analyst. ${getLanguageSystemInstruction(lang)}`,
      model: settings.default_ai_model,
      imageBase64: extracted.imageBase64,
      imageMimeType: extracted.imageMimeType,
    })) {
      if (chunk.text) summaryText += chunk.text;
      if (chunk.usage) {
        inputTokens = chunk.usage.inputTokens;
        outputTokens = chunk.usage.outputTokens;
      }
    }

    const saved = await db.saveFile({
      user_id: user.id,
      chat_id: null,
      file_name: file.name,
      file_type: file.type || "application/octet-stream",
      file_size: file.size,
      storage_path: storagePath,
      extracted_text: extracted.extractedText,
      summary: summaryText || "Summary generated.",
    });

    await db.logApiUsage({
      user_id: user.id,
      provider: provider.name,
      model: settings.default_ai_model,
      feature: "file",
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      estimated_cost_usd: estimateCostUsd(
        provider.name,
        "file",
        inputTokens,
        outputTokens
      ),
      status: "success",
      latency_ms: Date.now() - startedAt,
    });

    return NextResponse.json({
      file: saved,
      credits: deduction.balance,
    });
  } catch (err) {
    const refund = await db.refundCredits(
      user.id,
      cost,
      "file_analysis",
      `Automatic refund: ${err instanceof Error ? err.message : "File analysis error"}`,
      requestId
    );
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "File analysis failed",
        refunded: cost,
        credits: refund.balance,
      },
      { status: 500 }
    );
  }
}
