import crypto from "crypto";
import { NextResponse } from "next/server";
import { estimateCostUsd, getActiveAIProvider } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { checkImagePromptSafety } from "@/lib/security/safety";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

export const maxDuration = 60;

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

  const rl = checkRateLimit(`image:${user.id}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many image requests. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: {
    prompt?: string;
    style?: string;
    aspectRatio?: string;
    baseImageBase64?: string;
    baseImageMimeType?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const prompt = (body.prompt || "").trim();
  if (!prompt) {
    return NextResponse.json(
      { error: "Please describe the image you want to create." },
      { status: 400 }
    );
  }

  // Strict safety check for image prompts BEFORE deducting credits
  const safety = checkImagePromptSafety(prompt);
  if (!safety.safe) {
    return NextResponse.json(
      { error: `Safety policy: ${safety.reason}` },
      { status: 400 }
    );
  }

  const settings = await db.getSettings();
  const cost = settings.image_credit_cost;
  const requestId = crypto.randomUUID();
  const isEdit = Boolean(body.baseImageBase64);

  const deduction = await db.deductCredits(
    user.id,
    cost,
    "image_generation",
    isEdit ? `Image edit: ${prompt.slice(0, 60)}` : `Image gen: ${prompt.slice(0, 60)}`,
    requestId
  );

  if (!deduction.success) {
    return NextResponse.json(
      {
        error: deduction.error || "Insufficient credits for image generation.",
        balance: deduction.balance ?? user.credits,
        required: cost,
      },
      { status: deduction.blocked ? 403 : 402 }
    );
  }

  const startedAt = Date.now();

  try {
    const provider = await getActiveAIProvider();
    const result = await provider.generateImage({
      prompt,
      style: body.style || "photorealistic",
      aspectRatio: body.aspectRatio || "1:1",
      baseImageBase64: body.baseImageBase64,
      baseImageMimeType: body.baseImageMimeType,
    });

    let imageUrl = `data:${result.mimeType};base64,${result.imageBase64}`;
    let storagePath: string | null = null;

    // Upload to Supabase Storage when configured
    const admin = getSupabaseAdminClient();
    if (admin) {
      const ext = result.mimeType.includes("jpeg") ? "jpg" : "png";
      const filePath = `${user.id}/${requestId}.${ext}`;
      const buffer = Buffer.from(result.imageBase64, "base64");
      const { error: uploadErr } = await admin.storage
        .from("kathi-images")
        .upload(filePath, buffer, {
          contentType: result.mimeType,
          upsert: false,
        });
      if (!uploadErr) {
        const { data: pub } = admin.storage
          .from("kathi-images")
          .getPublicUrl(filePath);
        if (pub?.publicUrl) {
          imageUrl = pub.publicUrl;
          storagePath = filePath;
        }
      }
    }

    const saved = await db.saveImage({
      user_id: user.id,
      prompt,
      style: body.style || "photorealistic",
      aspect_ratio: body.aspectRatio || "1:1",
      is_edit: isEdit,
      image_url: imageUrl,
      storage_path: storagePath,
      provider: result.provider,
      model: result.model,
    });

    await db.logApiUsage({
      user_id: user.id,
      provider: result.provider,
      model: result.model,
      feature: "image",
      input_tokens: 0,
      output_tokens: 0,
      estimated_cost_usd: estimateCostUsd(result.provider, "image", 0, 0),
      status: "success",
      latency_ms: Date.now() - startedAt,
    });

    return NextResponse.json({
      image: saved,
      credits: deduction.balance,
    });
  } catch (err) {
    // Automatic credit refund if image generation fails
    const refund = await db.refundCredits(
      user.id,
      cost,
      "image_generation",
      `Automatic refund: ${err instanceof Error ? err.message : "Image gen error"}`,
      requestId
    );

    await db.logApiUsage({
      user_id: user.id,
      provider: settings.default_ai_provider,
      model: "image",
      feature: "image",
      input_tokens: 0,
      output_tokens: 0,
      estimated_cost_usd: 0,
      status: "failed",
      latency_ms: Date.now() - startedAt,
    });

    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Image generation failed",
        refunded: cost,
        credits: refund.balance,
      },
      { status: 500 }
    );
  }
}
