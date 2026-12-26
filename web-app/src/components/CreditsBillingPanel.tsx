"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  AppSettings,
  CreditTransaction,
  LanguageCode,
  PaymentRecord,
  UserProfile,
} from "@/lib/types";

interface CreditsBillingPanelProps {
  user: UserProfile;
  settings: AppSettings;
  lang: LanguageCode;
  onUserRefresh: () => void;
}

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Razorpay?: any;
  }
}

export function CreditsBillingPanel({
  user,
  settings,
  onUserRefresh,
}: CreditsBillingPanelProps) {
  const [balance, setBalance] = useState(user.credits);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [upgrading, setUpgrading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/credits");
      if (res.ok) {
        const data = await res.json();
        setBalance(data.balance);
        setTransactions(data.transactions || []);
        setPayments(data.payments || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadRazorpayScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handleUpgradePro = async () => {
    setError(null);
    setStatusMsg(null);
    setUpgrading(true);

    try {
      const orderRes = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro" }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        throw new Error(orderData.error || "Could not create Razorpay order");
      }

      // If Razorpay is in test/simulation mode (no live Razorpay keys configured yet)
      if (orderData.demoMode) {
        const verifyRes = await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            razorpay_order_id: orderData.orderId,
            razorpay_payment_id: `pay_demo_${Date.now()}`,
            razorpay_signature: orderData.demoSignature,
            method: "upi",
          }),
        });
        const vData = await verifyRes.json();
        if (!verifyRes.ok) throw new Error(vData.error || "Verification failed");
        setStatusMsg(
          `Pro plan activated! Added ${vData.credits_granted?.toLocaleString()} credits (Demo Razorpay mode).`
        );
        await loadData();
        onUserRefresh();
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error("Failed to load Razorpay Checkout SDK.");
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency,
        name: "Kathi AI",
        description: `Pro Plan — ${settings.pro_monthly_credits.toLocaleString()} monthly credits`,
        order_id: orderData.orderId,
        prefill: {
          name: user.full_name,
          email: user.email,
        },
        theme: { color: "#0D9488" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          const vData = await verifyRes.json();
          if (!verifyRes.ok) {
            setError(vData.error || "Payment verification failed");
          } else {
            setStatusMsg(
              `Payment verified! ${vData.credits_granted?.toLocaleString()} credits added to your account.`
            );
            await loadData();
            onUserRefresh();
          }
        },
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upgrade failed");
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full p-5 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Credits & Plans</h2>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Server-verified balance, automatic refunds on failures, and Razorpay UPI/Card billing.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-xs font-medium cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-700 dark:text-teal-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Top Balance + Plan Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {/* Current Balance */}
        <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Available Balance
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent-text)] uppercase">
              {user.plan} Plan
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <Coins className="w-7 h-7 text-[var(--accent)]" />
            <span className="text-4xl font-bold tracking-tight">
              {balance.toLocaleString()}
            </span>
            <span className="text-sm text-[var(--text-muted)]">credits</span>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-center text-xs">
            <div className="p-2 rounded-xl bg-[var(--bg-subtle)]">
              <div className="font-bold text-[var(--text-primary)]">
                {settings.chat_credit_cost} cr
              </div>
              <div className="text-[var(--text-muted)]">Chat</div>
            </div>
            <div className="p-2 rounded-xl bg-[var(--bg-subtle)]">
              <div className="font-bold text-[var(--text-primary)]">
                {settings.file_credit_cost} cr
              </div>
              <div className="text-[var(--text-muted)]">File Analysis</div>
            </div>
            <div className="p-2 rounded-xl bg-[var(--bg-subtle)]">
              <div className="font-bold text-[var(--text-primary)]">
                {settings.image_credit_cost} cr
              </div>
              <div className="text-[var(--text-muted)]">Image Gen</div>
            </div>
          </div>
        </div>

        {/* Pro Plan Upgrade Card */}
        <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--accent)]/40 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--accent)]">
                <Sparkles className="w-4 h-4" /> Kathi AI Pro
              </span>
              <span className="text-xl font-bold">
                ₹{settings.pro_price_inr}
                <span className="text-xs font-normal text-[var(--text-muted)]">
                  /month
                </span>
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Get <strong>{settings.pro_monthly_credits.toLocaleString()} credits/month</strong>{" "}
              (vs {settings.free_daily_credits}/day on Free), priority streaming,
              HD image generation, and document analysis.
            </p>
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Razorpay Secure Checkout · UPI, RuPay, Visa & Mastercard</span>
            </div>
          </div>

          <button
            type="button"
            disabled={upgrading}
            onClick={handleUpgradePro}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
          >
            {upgrading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CreditCard className="w-4 h-4" />
            )}
            <span>Pay ₹{settings.pro_price_inr} via UPI / Card</span>
          </button>
        </div>
      </div>

      {/* Usage History Table */}
      <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">Credit Usage History</h3>
          <span className="text-xs text-[var(--text-muted)]">
            {transactions.length} entries
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            Loading history...
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            No credit transactions yet.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] max-h-[380px] overflow-y-auto">
            {transactions.map((tx) => {
              const isPositive = tx.amount >= 0;
              return (
                <div
                  key={tx.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isPositive
                          ? "bg-teal-500/15 text-teal-600 dark:text-teal-400"
                          : "bg-slate-500/10 text-[var(--text-muted)]"
                      }`}
                    >
                      {isPositive ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        {tx.description || tx.action}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {new Date(tx.created_at).toLocaleString()} · {tx.action}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-semibold font-mono ${
                        isPositive
                          ? "text-teal-600 dark:text-teal-400"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {isPositive ? `+${tx.amount}` : tx.amount}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Bal: {tx.balance_after}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Payment Receipts */}
      {payments.length > 0 && (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border-subtle)]">
            <h3 className="text-sm font-semibold">Payment Receipts</h3>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {payments.map((p) => (
              <div
                key={p.id}
                className="px-5 py-3 flex items-center justify-between text-xs sm:text-sm"
              >
                <div>
                  <div className="font-medium">
                    Pro Plan · ₹{(p.amount_paise / 100).toFixed(0)}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] font-mono">
                    {p.razorpay_payment_id || p.razorpay_order_id}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                    p.status === "verified"
                      ? "bg-teal-500/15 text-teal-600 dark:text-teal-400"
                      : "bg-amber-500/15 text-amber-600"
                  }`}
                >
                  {p.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
