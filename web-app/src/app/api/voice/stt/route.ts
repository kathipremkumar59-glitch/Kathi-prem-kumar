import { NextResponse } from "next/server";
import { getActiveAIProvider } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rateLimit";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rl = checkRateLimit(`stt:${user.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many transcription requests." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const { audioBase64, mimeType, language } = await request.json();
    if (!audioBase64) {
      return NextResponse.json({ error: "Audio payload is required" }, { status: 400 });
    }
    const provider = await getActiveAIProvider();
    const res = await provider.speechToText({
      audioBase64,
      mimeType: mimeType || "audio/webm",
      language,
    });
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Transcription failed" },
      { status: 500 }
    );
  }
}
