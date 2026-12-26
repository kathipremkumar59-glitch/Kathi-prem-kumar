import crypto from "crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db/store";

function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      method,
    } = await request.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { error: "Missing Razorpay verification fields." },
        { status: 400 }
      );
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    let signatureValid = false;

    if (keySecret) {
      // Production Razorpay HMAC-SHA256 verification
      const expected = crypto
        .createHmac("sha256", keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");
      signatureValid = timingSafeEqualHex(expected, String(razorpay_signature));
    } else if (
      process.env.NODE_ENV !== "production" &&
      String(razorpay_order_id).startsWith("order_demo_")
    ) {
      // Demo mode HMAC verification (never enabled in production!)
      const demoSecret = "kathi_demo_razorpay_secret";
      const expectedDemo = crypto
        .createHmac("sha256", demoSecret)
        .update(`${razorpay_order_id}|demo_check`)
        .digest("hex");
      signatureValid = timingSafeEqualHex(expectedDemo, String(razorpay_signature));
    }

    if (!signatureValid) {
      return NextResponse.json(
        { error: "Invalid payment signature. Credits were not added." },
        { status: 400 }
      );
    }

    // Atomic idempotent verification & crediting (NEVER credits twice!)
    const result = await db.verifyAndCreditPayment(
      String(razorpay_order_id),
      String(razorpay_payment_id),
      String(razorpay_signature),
      typeof method === "string" ? method : "upi/card"
    );

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Payment verification failed" },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification error" },
      { status: 500 }
    );
  }
}
