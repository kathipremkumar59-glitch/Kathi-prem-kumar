import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import type { AIProviderName } from "@/lib/types";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const patch: Record<string, unknown> = {};

    const numFields = [
      "chat_credit_cost",
      "file_credit_cost",
      "image_credit_cost",
      "free_daily_credits",
      "pro_monthly_credits",
      "pro_price_inr",
    ] as const;

    for (const field of numFields) {
      if (typeof body[field] === "number" && Number.isFinite(body[field]) && body[field] >= 0) {
        patch[field] = Math.floor(body[field]);
      }
    }

    if (
      body.default_ai_provider === "gemini" ||
      body.default_ai_provider === "openai" ||
      body.default_ai_provider === "custom"
    ) {
      patch.default_ai_provider = body.default_ai_provider as AIProviderName;
    }

    if (typeof body.default_ai_model === "string" && body.default_ai_model.trim()) {
      patch.default_ai_model = body.default_ai_model.trim();
    }

    const updated = await db.updateSettings(patch);
    return NextResponse.json({ settings: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update settings" },
      { status: 500 }
    );
  }
}
