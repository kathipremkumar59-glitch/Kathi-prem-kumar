import { NextResponse } from "next/server";
import { clearLocalSessionCookie } from "@/lib/auth/session";
import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function POST() {
  if (isSupabaseConfigured()) {
    const supabase = await getSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  }
  await clearLocalSessionCookie();
  return NextResponse.json({ success: true });
}
