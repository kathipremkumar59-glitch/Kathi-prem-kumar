"use client";

import React, { useState } from "react";
import { Bug, Code2, Loader2, Sparkles, Wand2 } from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { t } from "@/lib/i18n";
import type { AppSettings, LanguageCode } from "@/lib/types";

const CODE_LANGUAGES = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Java",
  "Kotlin",
  "SQL",
  "Go",
  "C++",
  "HTML / CSS",
];

interface CodeHelperPanelProps {
  settings: AppSettings;
  lang: LanguageCode;
  model: string;
  onCreditsUpdated: (newBalance: number) => void;
}

export function CodeHelperPanel({
  settings,
  lang,
  model,
  onCreditsUpdated,
}: CodeHelperPanelProps) {
  const [action, setAction] = useState<"write" | "explain" | "fix">("write");
  const [codeLang, setCodeLang] = useState("TypeScript");
  const [prompt, setPrompt] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [output, setOutput] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!prompt.trim() && !codeInput.trim()) || running) return;
    setError(null);
    setOutput("");
    setRunning(true);

    const composedPrompt =
      action === "write"
        ? `Write clean, well-documented ${codeLang} code for:\n${prompt}\n${codeInput ? `\nContext:\n\`\`\`${codeLang.toLowerCase()}\n${codeInput}\n\`\`\`` : ""}`
        : action === "explain"
        ? `Explain the following ${codeLang} code clearly step by step${prompt ? ` (focus on: ${prompt})` : ""}:\n\`\`\`${codeLang.toLowerCase()}\n${codeInput}\n\`\`\``
        : `Find bugs, edge cases, and fix the following ${codeLang} code${prompt ? `. Problem description: ${prompt}` : ""}:\n\`\`\`${codeLang.toLowerCase()}\n${codeInput}\n\`\`\``;

    try {
      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: composedPrompt,
          mode: "code",
          codeAction: action,
          codeLanguage: codeLang,
          language: lang,
          model,
        }),
      });

      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Code helper request failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const frames = buf.split("\n\n");
        buf = frames.pop() || "";

        for (const frame of frames) {
          let ev = "message";
          let dataStr = "";
          for (const line of frame.split("\n")) {
            if (line.startsWith("event:")) ev = line.slice(6).trim();
            if (line.startsWith("data:")) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;
          const payload = JSON.parse(dataStr);
          if (ev === "meta" && typeof payload.credits === "number") {
            onCreditsUpdated(payload.credits);
          } else if (ev === "delta" && payload.text) {
            setOutput((prev) => prev + payload.text);
          } else if (ev === "error") {
            if (typeof payload.credits === "number") onCreditsUpdated(payload.credits);
            throw new Error(payload.error || "Code generation error");
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Code helper failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full p-5 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <Code2 className="w-5 h-5 text-[var(--accent)]" />
            <span>{t(lang, "codeHelper")}</span>
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Write new functions, explain complex snippets, or debug and fix broken code ({settings.chat_credit_cost} credit).
          </p>
        </div>

        <select
          value={codeLang}
          onChange={(e) => setCodeLang(e.target.value)}
          className="text-xs sm:text-sm font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 focus:outline-none focus:border-[var(--accent)]"
        >
          {CODE_LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-2 max-w-md">
        {[
          { id: "write" as const, label: t(lang, "writeCode"), icon: <Wand2 className="w-4 h-4" /> },
          { id: "explain" as const, label: t(lang, "explainCode"), icon: <Sparkles className="w-4 h-4" /> },
          { id: "fix" as const, label: t(lang, "fixCode"), icon: <Bug className="w-4 h-4" /> },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setAction(item.id)}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer ${
              action === item.id
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <form
        onSubmit={handleRun}
        className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4"
      >
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            {action === "write"
              ? "What should the code do?"
              : action === "explain"
              ? "Specific question (optional)"
              : "Error message or bug description (optional)"}
          </label>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              action === "write"
                ? "e.g., Build a debounce hook with TypeScript generics"
                : action === "explain"
                ? "e.g., Explain time complexity and edge cases"
                : "e.g., TypeError: Cannot read properties of undefined"
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            {action === "write" ? "Existing code context (optional)" : "Paste your code"}
          </label>
          <textarea
            rows={7}
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder={`// Paste your ${codeLang} code here...`}
            className="w-full px-3.5 py-3 rounded-xl border border-[var(--border-subtle)] bg-[#0f172a] text-slate-100 font-mono text-xs leading-relaxed focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={running || (!prompt.trim() && !codeInput.trim())}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
        >
          {running ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Code2 className="w-4 h-4" />
          )}
          <span>
            {running
              ? "Processing..."
              : action === "write"
              ? "Generate Code"
              : action === "explain"
              ? "Explain Code"
              : "Fix Code"}
          </span>
        </button>
      </form>

      {output && (
        <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <MarkdownRenderer content={output} />
        </div>
      )}
    </div>
  );
}
