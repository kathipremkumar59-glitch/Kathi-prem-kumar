import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";

export async function PATCH(request: Request) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const { userId, is_blocked, blocked_reason, plan, creditDelta } =
      await request.json();

    if (!userId || typeof userId !== "string") {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }

    if (userId === admin.id && is_blocked === true) {
      return NextResponse.json(
        { error: "You cannot block your own admin account." },
        { status: 400 }
      );
    }

    let updated = await db.getProfile(userId);
    if (!updated) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (typeof creditDelta === "number" && creditDelta !== 0) {
      updated = await db.adminAdjustCredits(
        userId,
        Math.trunc(creditDelta),
        `Admin credit adjustment (${creditDelta > 0 ? "+" : ""}${Math.trunc(creditDelta)})`
      );
    }

    const profilePatch: {
      is_blocked?: boolean;
      blocked_reason?: string | null;
      plan?: "free" | "pro";
    } = {};

    if (typeof is_blocked === "boolean") {
      profilePatch.is_blocked = is_blocked;
      profilePatch.blocked_reason = is_blocked
        ? String(blocked_reason || "Suspended by administrator for policy violation")
        : null;
    }

    if (plan === "free" || plan === "pro") {
      profilePatch.plan = plan;
    }

    if (Object.keys(profilePatch).length > 0) {
      updated = await db.updateProfile(userId, profilePatch);
    }

    return NextResponse.json({ user: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update user" },
      { status: 500 }
    );
  }
}
