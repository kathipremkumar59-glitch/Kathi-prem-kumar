import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import type { LanguageCode } from "@/lib/types";

export async function GET() {
  try {
    const [user, settings] = await Promise.all([
      getCurrentUser(),
      db.getSettings(),
    ]);
    return NextResponse.json({
      user,
      settings,
      authMode: isSupabaseConfigured() ? "supabase" : "local",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load session" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    const patch: {
      full_name?: string;
      avatar_url?: string;
      preferred_language?: LanguageCode;
    } = {};

    if (typeof body.full_name === "string") {
      patch.full_name = body.full_name.trim().slice(0, 80);
    }
    if (typeof body.avatar_url === "string") {
      patch.avatar_url = body.avatar_url.trim().slice(0, 500);
    }
    if (
      body.preferred_language === "en" ||
      body.preferred_language === "te" ||
      body.preferred_language === "hi"
    ) {
      patch.preferred_language = body.preferred_language;
    }

    const updated = await db.updateProfile(user.id, patch);
    return NextResponse.json({ user: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update profile" },
      { status: 500 }
    );
  }
}
