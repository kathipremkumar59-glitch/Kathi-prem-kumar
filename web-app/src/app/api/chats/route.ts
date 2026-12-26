import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import type { ChatMode, LanguageCode } from "@/lib/types";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") || undefined;
  const chats = await db.listChats(user.id, search);
  return NextResponse.json({ chats });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.is_blocked) {
    return NextResponse.json({ error: "Account is blocked." }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const chat = await db.createChat({
    userId: user.id,
    title: typeof body.title === "string" ? body.title.slice(0, 120) : "New Chat",
    mode: (body.mode as ChatMode) || "chat",
    model: typeof body.model === "string" ? body.model : undefined,
    language: (body.language as LanguageCode) || user.preferred_language || "en",
  });
  return NextResponse.json({ chat }, { status: 201 });
}
