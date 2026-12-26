"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Ban,
  Check,
  CreditCard,
  Loader2,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Users,
} from "lucide-react";
import type {
  AIProviderName,
  ApiUsageLog,
  AppSettings,
  PaymentRecord,
  UserProfile,
} from "@/lib/types";

interface AdminPanelProps {
  settings: AppSettings;
  onSettingsUpdated: (s: AppSettings) => void;
}

interface AdminStats {
  totalUsers: number;
  proUsers: number;
  blockedUsers: number;
  totalRevenueInr: number;
  totalApiCostUsd: number;
  totalApiRequests: number;
  totalTokens: number;
}

export function AdminPanel({ settings, onSettingsUpdated }: AdminPanelProps) {
  const [subTab, setSubTab] = useState<"users" | "settings" | "payments" | "costs">("users");
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [usageLogs, setUsageLogs] = useState<ApiUsageLog[]>([]);
  const [form, setForm] = useState<AppSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load admin data");
      setStats(data.stats);
      setUsers(data.users || []);
      setPayments(data.payments || []);
      setUsageLogs(data.usageLogs || []);
      if (data.settings) setForm(data.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admin load error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save settings");
      onSettingsUpdated(data.settings);
      setForm(data.settings);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: {
      is_blocked?: boolean;
      plan?: "free" | "pro";
      creditDelta?: number;
    }
  ) => {
    setError(null);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ...patch }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "User update failed");
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
    loadOverview();
  };

  return (
    <div className="max-w-6xl mx-auto w-full p-5 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <Shield className="w-5 h-5 text-[var(--accent)]" />
            <span>Admin Control Center</span>
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Manage users, editable credit rules, plans, Razorpay payments, and AI API costs.
          </p>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-xs font-medium cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-muted)]">Total Users</div>
            <div className="text-2xl font-bold mt-1">{stats.totalUsers}</div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {stats.proUsers} Pro · {stats.blockedUsers} Blocked
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-muted)]">Verified Revenue</div>
            <div className="text-2xl font-bold mt-1 text-teal-600 dark:text-teal-400">
              ₹{stats.totalRevenueInr.toLocaleString()}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Razorpay UPI & Cards
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-muted)]">Est. AI API Cost</div>
            <div className="text-2xl font-bold mt-1">
              ${stats.totalApiCostUsd.toFixed(4)}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {stats.totalTokens.toLocaleString()} tokens
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-muted)]">API Requests</div>
            <div className="text-2xl font-bold mt-1">{stats.totalApiRequests}</div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Provider: {form.default_ai_provider}
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-2">
        {[
          { id: "users" as const, label: "Users & Moderation", icon: <Users className="w-4 h-4" /> },
          { id: "settings" as const, label: "Credits, Plans & Provider", icon: <Settings className="w-4 h-4" /> },
          { id: "payments" as const, label: "Payments", icon: <CreditCard className="w-4 h-4" /> },
          { id: "costs" as const, label: "API Usage & Costs", icon: <Activity className="w-4 h-4" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              subTab === tab.id
                ? "bg-[var(--accent)] text-white"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-[var(--text-muted)]">
          Loading admin data...
        </div>
      ) : (
        <>
          {/* USERS TAB */}
          {subTab === "users" && (
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] text-[11px] uppercase">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Credits</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{u.full_name || "User"}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={u.plan}
                          onChange={(e) =>
                            handleUpdateUser(u.id, {
                              plan: e.target.value as "free" | "pro",
                            })
                          }
                          className="text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-1"
                        >
                          <option value="free">Free</option>
                          <option value="pro">Pro</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold">
                        {u.credits.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            u.is_blocked
                              ? "bg-red-500/15 text-red-500"
                              : "bg-teal-500/15 text-teal-600 dark:text-teal-400"
                          }`}
                        >
                          {u.is_blocked ? "Blocked" : "Active"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleUpdateUser(u.id, { creditDelta: 100 })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-xs font-medium cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> 100 cr
                        </button>
                        {u.role !== "admin" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateUser(u.id, { is_blocked: !u.is_blocked })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                              u.is_blocked
                                ? "bg-teal-500/15 text-teal-600 dark:text-teal-400"
                                : "bg-red-500/15 text-red-500"
                            }`}
                          >
                            <Ban className="w-3 h-3" />
                            {u.is_blocked ? "Unblock" : "Block"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* CREDITS & PLANS SETTINGS TAB */}
          {subTab === "settings" && (
            <form
              onSubmit={handleSaveSettings}
              className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-5 max-w-2xl"
            >
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Chat Message Cost
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.chat_credit_cost}
                    onChange={(e) =>
                      setForm({ ...form, chat_credit_cost: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    File Analysis Cost
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.file_credit_cost}
                    onChange={(e) =>
                      setForm({ ...form, file_credit_cost: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Image Gen Cost
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.image_credit_cost}
                    onChange={(e) =>
                      setForm({ ...form, image_credit_cost: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Free Plan (Daily Credits)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.free_daily_credits}
                    onChange={(e) =>
                      setForm({ ...form, free_daily_credits: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Pro Plan (Monthly Credits)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.pro_monthly_credits}
                    onChange={(e) =>
                      setForm({ ...form, pro_monthly_credits: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Pro Price (INR ₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.pro_price_inr}
                    onChange={(e) =>
                      setForm({ ...form, pro_price_inr: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-subtle)]">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Active AI Provider
                  </label>
                  <select
                    value={form.default_ai_provider}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        default_ai_provider: e.target.value as AIProviderName,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm"
                  >
                    <option value="gemini">Google Gemini (Official SDK)</option>
                    <option value="openai">OpenAI (Official SDK)</option>
                    <option value="custom">Custom OpenAI-Compatible Endpoint</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Default Model ID
                  </label>
                  <input
                    type="text"
                    value={form.default_ai_model}
                    onChange={(e) =>
                      setForm({ ...form, default_ai_model: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold transition cursor-pointer disabled:opacity-60"
              >
                {savingSettings ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : savedNotice ? (
                  <Check className="w-4 h-4" />
                ) : null}
                <span>{savedNotice ? "Settings Saved!" : "Save All Credit & Plan Rules"}</span>
              </button>
            </form>
          )}

          {/* PAYMENTS TAB */}
          {subTab === "payments" && (
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] text-[11px] uppercase">
                  <tr>
                    <th className="px-4 py-3">Order / Payment ID</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Credits</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-muted)]">
                        No Razorpay payments yet.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono text-xs">
                          <div>{p.razorpay_order_id}</div>
                          {p.razorpay_payment_id && (
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {p.razorpay_payment_id}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          ₹{(p.amount_paise / 100).toFixed(0)}
                        </td>
                        <td className="px-4 py-3 font-mono">
                          +{p.credits_granted.toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                              p.status === "verified"
                                ? "bg-teal-500/15 text-teal-600 dark:text-teal-400"
                                : "bg-amber-500/15 text-amber-600"
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                          {new Date(p.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* API COSTS TAB */}
          {subTab === "costs" && (
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] text-[11px] uppercase">
                  <tr>
                    <th className="px-4 py-3">Feature</th>
                    <th className="px-4 py-3">Provider / Model</th>
                    <th className="px-4 py-3">Tokens</th>
                    <th className="px-4 py-3">Est. Cost (USD)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {usageLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-muted)]">
                        No API calls recorded yet.
                      </td>
                    </tr>
                  ) : (
                    usageLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 capitalize font-medium">{log.feature}</td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {log.provider} / {log.model}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {(log.input_tokens + log.output_tokens).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          ${Number(log.estimated_cost_usd).toFixed(5)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              log.status === "success"
                                ? "bg-teal-500/15 text-teal-600 dark:text-teal-400"
                                : "bg-red-500/15 text-red-500"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">
                          {log.latency_ms}ms
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
