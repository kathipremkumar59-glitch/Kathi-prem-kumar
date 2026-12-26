import { NextResponse } from "next/server";
import { setLocalSessionCookie, verifyPassword } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const rl = checkRateLimit(`login:${getClientIp(request)}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const { email, password } = await request.json();
    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const supabase = await getSupabaseServerClient();
      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: String(email).trim(),
          password: String(password),
        });
        if (error || !data.user) {
          return NextResponse.json(
            { error: error?.message || "Invalid email or password." },
            { status: 401 }
          );
        }
        const profile = await db.ensureProfile({
          id: data.user.id,
          email: data.user.email || String(email).trim(),
        });
        if (profile.is_blocked) {
          await supabase.auth.signOut();
          return NextResponse.json(
            { error: profile.blocked_reason || "Account is suspended." },
            { status: 403 }
          );
        }
        return NextResponse.json({ user: profile });
      }
    }

    // Local dev auth
    const authEntry = db.getLocalAuthByEmail(String(email));
    if (!authEntry || !verifyPassword(String(password), authEntry.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const profile = await db.getProfile(authEntry.user_id);
    if (!profile) {
      return NextResponse.json({ error: "User profile not found." }, { status: 404 });
    }
    if (profile.is_blocked) {
      return NextResponse.json(
        { error: profile.blocked_reason || "Account is suspended by admin." },
        { status: 403 }
      );
    }

    await setLocalSessionCookie(profile.id);
    return NextResponse.json({ user: profile });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed" },
      { status: 500 }
    );
  }
}
