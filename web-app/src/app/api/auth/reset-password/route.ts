import crypto from "crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const rl = checkRateLimit(`reset:${getClientIp(request)}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many reset requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const { email, token, newPassword } = await request.json();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) {
      return NextResponse.json({ error: "Email is required." }, { status: 400 });
    }

    if (isSupabaseConfigured()) {
      const supabase = await getSupabaseServerClient();
      if (supabase) {
        const origin = request.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${origin}/auth/callback?next=/profile`,
        });
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        return NextResponse.json({
          success: true,
          message: "Password reset link sent to your email.",
        });
      }
    }

    // Local mode two-step reset
    if (token && newPassword) {
      if (String(newPassword).length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters." },
          { status: 400 }
        );
      }
      const ok = db.resetLocalPassword(
        cleanEmail,
        String(token),
        hashPassword(String(newPassword))
      );
      if (!ok) {
        return NextResponse.json(
          { error: "Invalid reset token or email." },
          { status: 400 }
        );
      }
      return NextResponse.json({
        success: true,
        message: "Password updated! You can now sign in.",
      });
    }

    const resetCode = crypto.randomInt(100000, 999999).toString();
    const found = db.setLocalResetToken(cleanEmail, resetCode);
    return NextResponse.json({
      success: true,
      message: found
        ? "Local dev mode: use the 6-digit reset code below."
        : "If an account exists for that email, a reset link has been sent.",
      ...(found ? { devResetCode: resetCode } : {}),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Reset failed" },
      { status: 500 }
    );
  }
}
