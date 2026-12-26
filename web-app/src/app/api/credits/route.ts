import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [settings, transactions, payments] = await Promise.all([
    db.getSettings(),
    db.listCreditTransactions(user.id, 100),
    db.listPayments(user.id),
  ]);

  return NextResponse.json({
    balance: user.credits,
    plan: user.plan,
    pro_expires_at: user.pro_expires_at,
    settings,
    transactions,
    payments,
  });
}
