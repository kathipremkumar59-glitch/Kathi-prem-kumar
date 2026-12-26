"use client";

import React, { useState } from "react";
import { ArrowRight, KeyRound, Loader2, Mail, ShieldCheck, User } from "lucide-react";
import { KathiLogo } from "./KathiLogo";
import { LANGUAGES, t } from "@/lib/i18n";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { LanguageCode, UserProfile } from "@/lib/types";

interface AuthScreenProps {
  authMode: "supabase" | "local";
  lang: LanguageCode;
  onLangChange: (lang: LanguageCode) => void;
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthScreen({
  authMode,
  lang,
  onLangChange,
  onAuthenticated,
}: AuthScreenProps) {
  const [tab, setTab] = useState<"login" | "signup" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      if (tab === "login") {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Sign in failed");
        onAuthenticated(data.user);
      } else if (tab === "signup") {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, fullName }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Sign up failed");
        if (data.requiresEmailVerification) {
          setInfo("Check your inbox to verify your email, then sign in.");
          setTab("login");
        } else {
          onAuthenticated(data.user);
        }
      } else {
        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            ...(resetToken ? { token: resetToken, newPassword } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Reset failed");
        setInfo(data.message);
        if (data.devResetCode) {
          setDevCode(data.devResetCode);
        } else if (resetToken) {
          setResetToken("");
          setNewPassword("");
          setDevCode(null);
          setTab("login");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication error");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError(
        "Google Sign-In requires Supabase OAuth keys (NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY). Use Email sign-in in local mode."
      );
      return;
    }
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (oauthErr) setError(oauthErr.message);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-5 py-5 flex items-center justify-between">
        <KathiLogo size={36} subtitle={t(lang, "tagline")} />
        <div className="flex items-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-1">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => onLangChange(l.code)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                lang === l.code
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              {l.native}
            </button>
          ))}
        </div>
      </header>

      {/* Main Centered Split Layout */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-4xl grid md:grid-cols-2 gap-8 items-center">
          {/* Left Editorial Intro */}
          <div className="space-y-5 px-2">
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight leading-tight text-[var(--text-primary)]">
              {t(lang, "welcomeTitle")}
            </h1>
            <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
              {t(lang, "welcomeSubtitle")}
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2 text-sm">
              <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <div className="font-semibold text-[var(--text-primary)]">50 Free Credits / day</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  Daily auto-refill on Free plan
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <div className="font-semibold text-[var(--text-primary)]">EN · తెలుగు · हिन्दी</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  Multilingual chat & voice
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <div className="font-semibold text-[var(--text-primary)]">PDF, Word & Excel</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  Summarize & ask questions
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <div className="font-semibold text-[var(--text-primary)]">Image Studio</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  Generate, edit & save gallery
                </div>
              </div>
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 sm:p-7 shadow-sm">
            {/* Tabs */}
            <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] mb-6">
              <button
                type="button"
                onClick={() => {
                  setTab("login");
                  setError(null);
                  setInfo(null);
                }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  tab === "login"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-muted)]"
                }`}
              >
                {t(lang, "signIn")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("signup");
                  setError(null);
                  setInfo(null);
                }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  tab === "signup"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-muted)]"
                }`}
              >
                {t(lang, "signUp")}
              </button>
            </div>

            {/* Google OAuth */}
            {tab !== "reset" && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-medium transition cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  Continue with Google
                </button>

                <div className="relative my-5 flex items-center">
                  <div className="flex-1 border-t border-[var(--border-subtle)]" />
                  <span className="px-3 text-xs text-[var(--text-muted)]">or with email</span>
                  <div className="flex-1 border-t border-[var(--border-subtle)]" />
                </div>
              </>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === "signup" && (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Prem Kumar"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              {tab !== "reset" && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      Password
                    </label>
                    {tab === "login" && (
                      <button
                        type="button"
                        onClick={() => {
                          setTab("reset");
                          setError(null);
                          setInfo(null);
                        }}
                        className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {t(lang, "forgotPassword")}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              )}

              {tab === "reset" && devCode && (
                <>
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
                    Dev reset code: <strong className="font-mono">{devCode}</strong>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      6-Digit Reset Code
                    </label>
                    <input
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm font-mono focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs">
                  {error}
                </div>
              )}
              {info && (
                <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-700 dark:text-teal-300 text-xs">
                  {info}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>
                      {tab === "login"
                        ? t(lang, "signIn")
                        : tab === "signup"
                        ? t(lang, "signUp")
                        : devCode
                        ? "Update Password"
                        : "Send Reset Link"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {tab === "reset" && (
                <button
                  type="button"
                  onClick={() => {
                    setTab("login");
                    setDevCode(null);
                    setError(null);
                    setInfo(null);
                  }}
                  className="w-full text-center text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Back to Sign In
                </button>
              )}
            </form>

            {authMode === "local" && (
              <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex items-start gap-2 text-[11px] text-[var(--text-muted)]">
                <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                <span>
                  Running in local mode. Admin demo login:{" "}
                  <code className="font-mono text-[var(--text-secondary)]">
                    admin@kathiai.app
                  </code>{" "}
                  /{" "}
                  <code className="font-mono text-[var(--text-secondary)]">
                    Admin@123
                  </code>
                </span>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
