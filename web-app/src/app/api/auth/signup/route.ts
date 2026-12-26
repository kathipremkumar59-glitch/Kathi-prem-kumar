import { NextResponse } from "next/server";
import { hashPassword, setLocalSessionCookie } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const rl = checkRateLimit(`signup:${getClientIp(request)}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const { email, password, fullName } = await request.json();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPass = String(password || "");
    const cleanName = String(fullName || "").trim().slice(0, 80);

    if (!cleanEmail || !cleanEmail.includes("@")) {
      return NextResponse.json({ error: "Valid email is required." }, { status: 400 });
    }
    if (cleanPass.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const supabase = await getSupabaseServerClient();
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: cleanPass,
          options: {
            data: { full_name: cleanName || cleanEmail.split("@")[0] },
          },
        });
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        if (data.user) {
          const profile = await db.ensureProfile({
            id: data.user.id,
            email: cleanEmail,
            full_name: cleanName || cleanEmail.split("@")[0],
          });
          return NextResponse.json({
            user: profile,
            requiresEmailVerification: !data.session,
          });
        }
      }
    }

    // Local dev auth
    const profile = await db.createLocalAuthUser({
      email: cleanEmail,
      passwordHash: hashPassword(cleanPass),
      fullName: cleanName || cleanEmail.split("@")[0],
    });
    await setLocalSessionCookie(profile.id);
    return NextResponse.json({ user: profile, requiresEmailVerification: false });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sign up failed" },
      { status: 400 }
    );
  }
}
