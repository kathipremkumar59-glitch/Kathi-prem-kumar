"use client";

import React, { useState } from "react";
import { Check, Loader2, Shield, Sparkles, User } from "lucide-react";
import { LANGUAGES } from "@/lib/i18n";
import type { LanguageCode, UserProfile } from "@/lib/types";

interface ProfilePanelProps {
  user: UserProfile;
  onUpdated: (user: UserProfile) => void;
}

export function ProfilePanel({ user, onUpdated }: ProfilePanelProps) {
  const [fullName, setFullName] = useState(user.full_name || "");
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url || "");
  const [language, setLanguage] = useState<LanguageCode>(user.preferred_language || "en");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          avatar_url: avatarUrl,
          preferred_language: language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      onUpdated(data.user);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-5 sm:p-8 space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight">User Profile</h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Manage your Kathi AI account details and preferred language.
        </p>
      </div>

      <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center font-bold text-lg overflow-hidden">
            {user.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatar_url} alt={user.full_name} className="w-full h-full object-cover" />
            ) : (
              (user.full_name || user.email || "U").slice(0, 1).toUpperCase()
            )}
          </div>
          <div>
            <div className="font-semibold text-[15px] flex items-center gap-2">
              {user.full_name || "Kathi User"}
              {user.role === "admin" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <Shield className="w-3 h-3" /> Admin
                </span>
              )}
            </div>
            <div className="text-xs text-[var(--text-muted)]">{user.email}</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-xl bg-[var(--bg-subtle)] text-right">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              {user.plan === "pro" ? "Pro Plan" : "Free Plan"}
            </div>
            <div className="text-sm font-bold text-[var(--accent)] flex items-center gap-1 justify-end">
              <Sparkles className="w-3.5 h-3.5" />
              {user.credits.toLocaleString()} credits
            </div>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4"
      >
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Display Name
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3" />
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Avatar URL (optional)
          </label>
          <input
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Preferred Language (UI & AI Replies)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLanguage(l.code)}
                className={`py-2.5 px-3 rounded-xl border text-sm font-medium transition cursor-pointer ${
                  language === l.code
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)]"
                }`}
              >
                {l.native}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 text-red-500 text-xs">{error}</div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold transition cursor-pointer disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : saved ? (
            <Check className="w-4 h-4" />
          ) : null}
          <span>{saved ? "Saved!" : "Save Changes"}</span>
        </button>
      </form>
    </div>
  );
}
