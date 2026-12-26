import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const [users, settings, payments, usageLogs] = await Promise.all([
    db.listProfiles(),
    db.getSettings(),
    db.listPayments(),
    db.listApiUsageLogs(200),
  ]);

  const totalRevenueInr = payments
    .filter((p) => p.status === "verified")
    .reduce((sum, p) => sum + p.amount_paise / 100, 0);

  const totalApiCostUsd = usageLogs.reduce(
    (sum, log) => sum + Number(log.estimated_cost_usd || 0),
    0
  );

  const totalTokens = usageLogs.reduce(
    (sum, log) => sum + (log.input_tokens || 0) + (log.output_tokens || 0),
    0
  );

  return NextResponse.json({
    stats: {
      totalUsers: users.length,
      proUsers: users.filter((u) => u.plan === "pro").length,
      blockedUsers: users.filter((u) => u.is_blocked).length,
      totalRevenueInr,
      totalApiCostUsd: Number(totalApiCostUsd.toFixed(6)),
      totalApiRequests: usageLogs.length,
      totalTokens,
    },
    users,
    settings,
    payments,
    usageLogs,
  });
}
