import crypto from "crypto";
import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import { checkRateLimit } from "@/lib/security/rateLimit";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (user.is_blocked) {
    return NextResponse.json({ error: "Account is suspended." }, { status: 403 });
  }

  const rl = checkRateLimit(`pay-order:${user.id}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many payment attempts. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const settings = await db.getSettings();
  const amountPaise = settings.pro_price_inr * 100;
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  try {
    if (keyId && keySecret) {
      const razorpay = new Razorpay({
        key_id: keyId,
        key_secret: keySecret,
      });

      const order = await razorpay.orders.create({
        amount: amountPaise,
        currency: "INR",
        receipt: `kathi_${user.id.slice(0, 8)}_${Date.now()}`,
        notes: {
          userId: user.id,
          plan: "pro",
        },
      });

      await db.createPaymentOrder({
        userId: user.id,
        orderId: order.id,
        amountPaise,
        plan: "pro",
      });

      return NextResponse.json({
        orderId: order.id,
        amountPaise,
        currency: "INR",
        keyId,
        demoMode: false,
      });
    }

    // Local / Demo Razorpay order (when live Razorpay keys are not set yet)
    const demoOrderId = `order_demo_${crypto.randomBytes(6).toString("hex")}`;
    await db.createPaymentOrder({
      userId: user.id,
      orderId: demoOrderId,
      amountPaise,
      plan: "pro",
    });

    const demoSecret = process.env.RAZORPAY_KEY_SECRET || "kathi_demo_razorpay_secret";
    const demoSignature = crypto
      .createHmac("sha256", demoSecret)
      .update(`${demoOrderId}|demo_check`)
      .digest("hex");

    return NextResponse.json({
      orderId: demoOrderId,
      amountPaise,
      currency: "INR",
      keyId: "rzp_test_demo",
      demoMode: true,
      demoSignature,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create order" },
      { status: 500 }
    );
  }
}
