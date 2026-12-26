"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Volume2,
  VolumeX,
} from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { KathiLogo } from "./KathiLogo";
import { t } from "@/lib/i18n";
import type { LanguageCode, Message, SearchSource } from "@/lib/types";

interface ChatPanelProps {
  chatId: string | null;
  messages: Message[];
  lang: LanguageCode;
  model: string;
  creditCost: number;
  onChatCreated: (chatId: string) => void;
  onMessagesChange: React.Dispatch<React.SetStateAction<Message[]>>;
  onCreditsUpdated: (newBalance: number) => void;
  onRefreshChats: () => void;
}

const STARTER_PROMPTS: Record<LanguageCode, string[]> = {
  en: [
    "Explain how UPI payments work in India with a clean diagram",
    "Write a Next.js API route with rate limiting in TypeScript",
    "Compare PostgreSQL vs MongoDB for a SaaS app",
    "Search latest AI breakthroughs this month",
  ],
  te: [
    "భారతదేశంలో UPI చెల్లింపులు ఎలా పనిచేస్తాయో సులభంగా వివరించండి",
    "TypeScript లో ఒక REST API ఉదాహరణ రాయండి",
    "క్లౌడ్ కంప్యూటింగ్ అంటే ఏమిటి?",
    "నేటి ముఖ్యమైన టెక్నాలజీ వార్తలు వెతకండి",
  ],
  hi: [
    "भारत में UPI पेमेंट कैसे काम करता है, सरल भाषा में समझाएं",
    "TypeScript में एक तेज़ API रूट लिखें",
    "क्लाउड कंप्यूटिंग के मुख्य फायदे क्या हैं?",
    "आज की प्रमुख टेक्नोलॉजी खबरें खोजें",
  ],
};

export function ChatPanel({
  chatId,
  messages,
  lang,
  model,
  creditCost,
  onChatCreated,
  onMessagesChange,
  onCreditsUpdated,
  onRefreshChats,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [enableSearch, setEnableSearch] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const sendMessage = async (
    promptText: string,
    options?: { regenerate?: boolean; forceSearch?: boolean }
  ) => {
    const clean = promptText.trim();
    if ((!clean && !options?.regenerate) || streaming) return;

    setError(null);
    setStreaming(true);

    const tempAssistantId = `stream-${Date.now()}`;
    if (options?.regenerate) {
      onMessagesChange((prev) => {
        const trimmed =
          prev.length > 0 && prev[prev.length - 1].role === "assistant"
            ? prev.slice(0, -1)
            : prev;
        return [
          ...trimmed,
          {
            id: tempAssistantId,
            chat_id: chatId || "",
            user_id: "",
            role: "assistant",
            content: "",
            sources: [],
            attachments: [],
            provider: null,
            model,
            tokens_used: 0,
            created_at: new Date().toISOString(),
          },
        ];
      });
    } else {
      setInput("");
      const userMsg: Message = {
        id: `user-${Date.now()}`,
        chat_id: chatId || "",
        user_id: "",
        role: "user",
        content: clean,
        sources: [],
        attachments: [],
        provider: null,
        model: null,
        tokens_used: 0,
        created_at: new Date().toISOString(),
      };
      const assistantPlaceholder: Message = {
        id: tempAssistantId,
        chat_id: chatId || "",
        user_id: "",
        role: "assistant",
        content: "",
        sources: [],
        attachments: [],
        provider: null,
        model,
        tokens_used: 0,
        created_at: new Date().toISOString(),
      };
      onMessagesChange((prev) => [...prev, userMsg, assistantPlaceholder]);
    }

    try {
      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: chatId || undefined,
          prompt: clean,
          regenerate: Boolean(options?.regenerate),
          enableSearch: options?.forceSearch ?? enableSearch,
          language: lang,
          model,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() || "";

        for (const frame of frames) {
          const lines = frame.split("\n");
          let eventName = "message";
          let dataStr = "";
          for (const line of lines) {
            if (line.startsWith("event:")) eventName = line.slice(6).trim();
            if (line.startsWith("data:")) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;
          const payload = JSON.parse(dataStr);

          if (eventName === "meta") {
            if (payload.chatId && payload.chatId !== chatId) {
              onChatCreated(payload.chatId);
            }
            if (typeof payload.credits === "number") {
              onCreditsUpdated(payload.credits);
            }
          } else if (eventName === "delta" && payload.text) {
            onMessagesChange((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, content: m.content + payload.text }
                  : m
              )
            );
          } else if (eventName === "sources" && Array.isArray(payload.sources)) {
            onMessagesChange((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, sources: payload.sources as SearchSource[] }
                  : m
              )
            );
          } else if (eventName === "done" && payload.message) {
            onMessagesChange((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? payload.message : m))
            );
            onRefreshChats();
          } else if (eventName === "error") {
            if (typeof payload.credits === "number") {
              onCreditsUpdated(payload.credits);
            }
            throw new Error(
              payload.refunded
                ? `${payload.error} (${payload.refunded} credit refunded automatically)`
                : payload.error || "Stream failed"
            );
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get response");
      onMessagesChange((prev) => prev.filter((m) => m.id !== tempAssistantId));
    } finally {
      setStreaming(false);
    }
  };

  const handleCopyMessage = async (msg: Message) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore
    }
  };

  const handleToggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    const SpeechRecognition =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError("Live browser voice recognition is not supported here. Use the Voice studio tab to record audio.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = lang === "te" ? "te-IN" : lang === "hi" ? "hi-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleSpeakMessage = async (msg: Message) => {
    if (speakingId === msg.id) {
      audioRef.current?.pause();
      window.speechSynthesis?.cancel();
      setSpeakingId(null);
      return;
    }

    setSpeakingId(msg.id);
    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: msg.content.slice(0, 1200), language: lang }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.audioBase64) {
          const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
          audioRef.current = audio;
          audio.onended = () => setSpeakingId(null);
          audio.onerror = () => setSpeakingId(null);
          await audio.play();
          return;
        }
      }
      throw new Error("Fallback to browser TTS");
    } catch {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(msg.content.slice(0, 1200));
        utter.lang = lang === "te" ? "te-IN" : lang === "hi" ? "hi-IN" : "en-IN";
        utter.onend = () => setSpeakingId(null);
        utter.onerror = () => setSpeakingId(null);
        window.speechSynthesis.speak(utter);
      } else {
        setSpeakingId(null);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0">
      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto pt-8 sm:pt-14 text-center space-y-6">
            <div className="flex justify-center">
              <KathiLogo size={48} showWordmark={false} />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {t(lang, "welcomeTitle")}
              </h1>
              <p className="text-sm text-[var(--text-muted)] max-w-lg mx-auto">
                {t(lang, "welcomeSubtitle")}
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5 text-left pt-2">
              {STARTER_PROMPTS[lang].map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    sendMessage(prompt, {
                      forceSearch: idx === 3 ? true : undefined,
                    })
                  }
                  className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition text-left cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              const isLastAssistant =
                !isUser && idx === messages.length - 1;

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="mt-1 shrink-0">
                      <KathiLogo size={28} showWordmark={false} />
                    </div>
                  )}

                  <div
                    className={`max-w-[88%] sm:max-w-[82%] ${
                      isUser
                        ? "rounded-2xl rounded-tr-sm px-4 py-3 bg-[var(--accent)] text-white"
                        : "flex-1 min-w-0"
                    }`}
                  >
                    {isUser ? (
                      <div className="text-[14.5px] whitespace-pre-wrap leading-relaxed">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {msg.content ? (
                          <MarkdownRenderer content={msg.content} />
                        ) : (
                          <div className="flex items-center gap-2 text-sm text-[var(--text-muted)] py-1">
                            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                            <span>Thinking...</span>
                          </div>
                        )}

                        {/* Web Search Sources */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="pt-2 border-t border-[var(--border-subtle)]">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5 flex items-center gap-1">
                              <Globe className="w-3 h-3 text-[var(--accent)]" />
                              {t(lang, "sources")}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.sources.map((src, i) => (
                                <a
                                  key={i}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-xs text-[var(--text-secondary)] hover:text-[var(--accent-text)] transition max-w-[260px] truncate"
                                >
                                  <span className="truncate">{src.title}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Action Bar */}
                        {msg.content && !streaming && (
                          <div className="flex items-center gap-1 pt-1">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                                  <span>{t(lang, "copied")}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{t(lang, "copy")}</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSpeakMessage(msg)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition cursor-pointer"
                            >
                              {speakingId === msg.id ? (
                                <>
                                  <VolumeX className="w-3.5 h-3.5 text-[var(--accent)]" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5" />
                                  <span>{t(lang, "listen")}</span>
                                </>
                              )}
                            </button>

                            {isLastAssistant && chatId && (
                              <button
                                type="button"
                                onClick={() =>
                                  sendMessage("", { regenerate: true })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>{t(lang, "regenerate")}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Error banner */}
      {error && (
        <div className="max-w-3xl w-full mx-auto px-4 pb-2">
          <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Composer */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-6 py-3">
        <div className="max-w-3xl mx-auto">
          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-app)] focus-within:border-[var(--accent)] transition p-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t(lang, "sendPlaceholder")}
              className="w-full resize-none bg-transparent px-2.5 py-1.5 text-sm focus:outline-none max-h-40"
            />
            <div className="flex items-center justify-between gap-2 pt-1.5 px-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEnableSearch((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                    enableSearch
                      ? "bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent)]/40"
                      : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{t(lang, "webSearch")}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                    listening
                      ? "bg-red-500/15 text-red-500 animate-pulse"
                      : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                  }`}
                  title={t(lang, "voiceInput")}
                >
                  {listening ? (
                    <MicOff className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {listening ? "Listening..." : t(lang, "voiceInput")}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">
                  {creditCost} credit / msg
                </span>
                <button
                  type="button"
                  disabled={streaming || !input.trim()}
                  onClick={() => sendMessage(input)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition disabled:opacity-45 cursor-pointer"
                >
                  {streaming ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Send</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
