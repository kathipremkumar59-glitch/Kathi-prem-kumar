"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Code2,
  Coins,
  FileText,
  Image as ImageIcon,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  Search,
  Shield,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import { AuthScreen } from "./AuthScreen";
import { ChatPanel } from "./ChatPanel";
import { KathiLogo } from "./KathiLogo";
import { ProfilePanel } from "./ProfilePanel";
import { AVAILABLE_MODELS, MODEL_GROUPS } from "@/lib/ai/models";
import { LANGUAGES, t } from "@/lib/i18n";
import type {
  AppSettings,
  Chat,
  LanguageCode,
  Message,
  UserProfile,
} from "@/lib/types";

export type WorkspaceTab =
  | "chat"
  | "images"
  | "files"
  | "code"
  | "billing"
  | "profile"
  | "admin";

export function WorkspaceShell({
  renderImagesTab,
  renderFilesTab,
  renderCodeTab,
  renderBillingTab,
  renderAdminTab,
}: {
  renderImagesTab?: (ctx: {
    user: UserProfile;
    settings: AppSettings;
    lang: LanguageCode;
    onCreditsUpdated: (n: number) => void;
  }) => React.ReactNode;
  renderFilesTab?: (ctx: {
    user: UserProfile;
    settings: AppSettings;
    lang: LanguageCode;
    onCreditsUpdated: (n: number) => void;
  }) => React.ReactNode;
  renderCodeTab?: (ctx: {
    user: UserProfile;
    settings: AppSettings;
    lang: LanguageCode;
    model: string;
    onCreditsUpdated: (n: number) => void;
  }) => React.ReactNode;
  renderBillingTab?: (ctx: {
    user: UserProfile;
    settings: AppSettings;
    lang: LanguageCode;
    onUserRefresh: () => void;
  }) => React.ReactNode;
  renderAdminTab?: (ctx: {
    user: UserProfile;
    settings: AppSettings;
    onSettingsUpdated: (s: AppSettings) => void;
  }) => React.ReactNode;
}) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [authMode, setAuthMode] = useState<"supabase" | "local">("local");
  const [lang, setLang] = useState<LanguageCode>("en");
  const [dark, setDark] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Chat state
  const [chats, setChats] = useState<Chat[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedModel, setSelectedModel] = useState("gemini-helium");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  useEffect(() => {
    const savedTheme = localStorage.getItem("kathi_theme");
    const prefersDark =
      savedTheme === "dark" ||
      (!savedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setDark(prefersDark);
    document.documentElement.classList.toggle("dark", prefersDark);
  }, []);

  const toggleTheme = () => {
    setDark((prev) => {
      const next = !prev;
      localStorage.setItem("kathi_theme", next ? "dark" : "light");
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  };

  const fetchSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      setAuthMode(data.authMode || "local");
      if (data.settings) {
        setSettings(data.settings);
        setSelectedModel(data.settings.default_ai_model || "gemini-helium");
      }
      if (data.user) {
        setUser(data.user);
        setLang(data.user.preferred_language || "en");
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchChats = useCallback(async (q = "") => {
    const url = q.trim()
      ? `/api/chats?search=${encodeURIComponent(q.trim())}`
      : "/api/chats";
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      setChats(data.chats || []);
    }
  }, []);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    if (user) {
      fetchChats(searchQuery);
    }
  }, [user, searchQuery, fetchChats]);

  const loadChat = async (id: string) => {
    setActiveChatId(id);
    setActiveTab("chat");
    setMobileMenuOpen(false);
    const res = await fetch(`/api/chats/${id}`);
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages || []);
    }
  };

  const handleNewChat = () => {
    setActiveChatId(null);
    setMessages([]);
    setActiveTab("chat");
    setMobileMenuOpen(false);
  };

  const handleRenameSubmit = async (id: string) => {
    if (!renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    const res = await fetch(`/api/chats/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: renameValue }),
    });
    if (res.ok) {
      setRenamingId(null);
      fetchChats(searchQuery);
    }
  };

  const handleDeleteChat = async (id: string) => {
    const res = await fetch(`/api/chats/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (activeChatId === id) {
        setActiveChatId(null);
        setMessages([]);
      }
      fetchChats(searchQuery);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setChats([]);
    setMessages([]);
    setActiveChatId(null);
  };

  const handleCreditsUpdated = (newBalance: number) => {
    setUser((prev) => (prev ? { ...prev, credits: newBalance } : prev));
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)]">
        <KathiLogo size={42} subtitle="Loading workspace..." />
      </div>
    );
  }

  if (!user || !settings) {
    return (
      <AuthScreen
        authMode={authMode}
        lang={lang}
        onLangChange={setLang}
        onAuthenticated={(u) => {
          setUser(u);
          setLang(u.preferred_language || "en");
          fetchSession();
        }}
      />
    );
  }

  const navItems: { id: WorkspaceTab; label: string; icon: React.ReactNode }[] = [
    { id: "chat", label: t(lang, "chat"), icon: <MessageSquare className="w-4 h-4" /> },
    { id: "images", label: t(lang, "images"), icon: <ImageIcon className="w-4 h-4" /> },
    { id: "files", label: t(lang, "files"), icon: <FileText className="w-4 h-4" /> },
    { id: "code", label: t(lang, "codeHelper"), icon: <Code2 className="w-4 h-4" /> },
    { id: "billing", label: t(lang, "billing"), icon: <Coins className="w-4 h-4" /> },
    { id: "profile", label: t(lang, "profile"), icon: <User className="w-4 h-4" /> },
    ...(user.role === "admin"
      ? [{ id: "admin" as WorkspaceTab, label: t(lang, "admin"), icon: <Shield className="w-4 h-4" /> }]
      : []),
  ];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] w-72">
      {/* Brand + New Chat */}
      <div className="p-4 border-b border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center justify-between">
          <KathiLogo size={32} />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={handleNewChat}
          className="w-full py-2 px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, "newChat")}</span>
        </button>
      </div>

      {/* Primary Workspace Nav */}
      <div className="p-2.5 border-b border-[var(--border-subtle)] grid grid-cols-2 gap-1">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              setMobileMenuOpen(false);
            }}
            className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
              activeTab === item.id
                ? "bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Chat History + Search */}
      <div className="p-3 pb-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(lang, "searchChats")}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-xs focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-1">
        {chats.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] text-center py-6 px-3">
            {t(lang, "noChats")}
          </p>
        ) : (
          chats.map((chat) => (
            <div
              key={chat.id}
              className={`group flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs transition ${
                activeChatId === chat.id && activeTab === "chat"
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] font-semibold"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/70"
              }`}
            >
              {renamingId === chat.id ? (
                <div className="flex-1 flex items-center gap-1">
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleRenameSubmit(chat.id);
                      if (e.key === "Escape") setRenamingId(null);
                    }}
                    className="flex-1 bg-[var(--bg-app)] border border-[var(--accent)] rounded px-1.5 py-0.5 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRenameSubmit(chat.id)}
                    className="p-1 text-[var(--accent)] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => loadChat(chat.id)}
                    className="flex-1 text-left truncate cursor-pointer"
                  >
                    {chat.title}
                  </button>
                  <button
                    type="button"
                    title={t(lang, "rename")}
                    onClick={() => {
                      setRenamingId(chat.id);
                      setRenameValue(chat.title);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[var(--bg-app)] text-[var(--text-muted)] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title={t(lang, "delete")}
                    onClick={() => handleDeleteChat(chat.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/10 text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          ))
        )}
      </div>

      {/* Footer Credits & User */}
      <div className="p-3 border-t border-[var(--border-subtle)] space-y-2.5">
        <button
          type="button"
          onClick={() => {
            setActiveTab("billing");
            setMobileMenuOpen(false);
          }}
          className="w-full p-2.5 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] transition flex items-center justify-between text-xs cursor-pointer"
        >
          <span className="font-medium flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              <strong>{user.credits.toLocaleString()}</strong>{" "}
              {t(lang, "creditsRemaining")}
            </span>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] text-[10px] font-bold uppercase text-[var(--accent)]">
            {user.plan}
          </span>
        </button>

        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className="flex items-center gap-2 min-w-0 cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center text-xs font-bold shrink-0">
              {(user.full_name || user.email).slice(0, 1).toUpperCase()}
            </div>
            <span className="text-xs font-medium truncate">
              {user.full_name || user.email}
            </span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            title={t(lang, "signOut")}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-screen flex overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex shrink-0">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="relative z-10">{SidebarContent}</div>
          <div
            className="flex-1 bg-black/45 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Header */}
        <header className="h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl hover:bg-[var(--bg-subtle)] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {activeTab === "chat" || activeTab === "code" ? (
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="text-xs sm:text-sm font-medium bg-[var(--bg-app)] border border-[var(--border-subtle)] rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-[var(--accent)] max-w-[210px] sm:max-w-[290px]"
              >
                {MODEL_GROUPS.map((group) => (
                  <optgroup key={group} label={group}>
                    {AVAILABLE_MODELS.filter((m) => m.group === group).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} · {m.badge}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            ) : (
              <span className="font-semibold text-sm capitalize">
                {navItems.find((n) => n.id === activeTab)?.label}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Language Switcher */}
            <div className="flex items-center bg-[var(--bg-app)] border border-[var(--border-subtle)] rounded-xl p-0.5">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                    lang === l.code
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {l.code === "en" ? "EN" : l.native}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] transition cursor-pointer"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 min-h-0 overflow-y-auto flex flex-col">
          {activeTab === "chat" && (
            <ChatPanel
              chatId={activeChatId}
              messages={messages}
              lang={lang}
              model={selectedModel}
              creditCost={settings.chat_credit_cost}
              onChatCreated={(id) => {
                setActiveChatId(id);
                fetchChats(searchQuery);
              }}
              onMessagesChange={setMessages}
              onCreditsUpdated={handleCreditsUpdated}
              onRefreshChats={() => fetchChats(searchQuery)}
            />
          )}

          {activeTab === "profile" && (
            <ProfilePanel
              user={user}
              onUpdated={(updated) => {
                setUser(updated);
                setLang(updated.preferred_language);
              }}
            />
          )}

          {activeTab === "images" &&
            (renderImagesTab ? (
              renderImagesTab({
                user,
                settings,
                lang,
                onCreditsUpdated: handleCreditsUpdated,
              })
            ) : (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                Image Studio coming in Stage 3...
              </div>
            ))}

          {activeTab === "files" &&
            (renderFilesTab ? (
              renderFilesTab({
                user,
                settings,
                lang,
                onCreditsUpdated: handleCreditsUpdated,
              })
            ) : (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                File Intelligence coming in Stage 4...
              </div>
            ))}

          {activeTab === "code" &&
            (renderCodeTab ? (
              renderCodeTab({
                user,
                settings,
                lang,
                model: selectedModel,
                onCreditsUpdated: handleCreditsUpdated,
              })
            ) : (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                Code Helper coming in Stage 4...
              </div>
            ))}

          {activeTab === "billing" &&
            (renderBillingTab ? (
              renderBillingTab({
                user,
                settings,
                lang,
                onUserRefresh: fetchSession,
              })
            ) : (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                Credits & Razorpay Billing coming in Stage 2 & 5...
              </div>
            ))}

          {activeTab === "admin" &&
            user.role === "admin" &&
            (renderAdminTab ? (
              renderAdminTab({
                user,
                settings,
                onSettingsUpdated: (s) => setSettings(s),
              })
            ) : (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                Admin Panel coming in Stage 5...
              </div>
            ))}
        </main>
      </div>
    </div>
  );
}
