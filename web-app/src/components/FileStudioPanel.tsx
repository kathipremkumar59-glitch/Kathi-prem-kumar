"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Send,
  Sparkles,
  Upload,
} from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { t } from "@/lib/i18n";
import type { AppSettings, LanguageCode, UploadedFile } from "@/lib/types";

interface FileStudioPanelProps {
  settings: AppSettings;
  lang: LanguageCode;
  onCreditsUpdated: (newBalance: number) => void;
}

export function FileStudioPanel({
  settings,
  lang,
  onCreditsUpdated,
}: FileStudioPanelProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<UploadedFile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [initialQuestion, setInitialQuestion] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [followUpAnswer, setFollowUpAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    const res = await fetch("/api/files");
    if (res.ok) {
      const data = await res.json();
      const list = (data.files || []) as UploadedFile[];
      setFiles(list);
      if (list.length > 0 && !selectedFile) {
        setSelectedFile(list[0]);
      }
    }
  }, [selectedFile]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    setFollowUpAnswer("");

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("language", lang);
      if (initialQuestion.trim()) {
        fd.append("question", initialQuestion.trim());
      }

      const res = await fetch("/api/files", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (typeof data.credits === "number") {
        onCreditsUpdated(data.credits);
      }
      if (!res.ok) {
        throw new Error(
          data.refunded
            ? `${data.error} (${data.refunded} credits refunded automatically)`
            : data.error || "File analysis failed"
        );
      }
      setFiles((prev) => [data.file, ...prev]);
      setSelectedFile(data.file);
      setInitialQuestion("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleAskFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !followUp.trim() || asking) return;
    setError(null);
    setAsking(true);
    setFollowUpAnswer("");

    try {
      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: followUp.trim(),
          mode: "file",
          fileId: selectedFile.id,
          language: lang,
        }),
      });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Question failed");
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
            setFollowUpAnswer((prev) => prev + payload.text);
          } else if (ev === "error") {
            if (typeof payload.credits === "number") onCreditsUpdated(payload.credits);
            throw new Error(payload.error || "Error answering question");
          }
        }
      }
      setFollowUp("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to answer question");
    } finally {
      setAsking(false);
    }
  };

  const getIcon = (name: string) => {
    const l = name.toLowerCase();
    if (/\.(xlsx|xls|csv)$/.test(l))
      return <FileSpreadsheet className="w-4 h-4 text-emerald-500" />;
    if (/\.(png|jpe?g|webp|gif)$/.test(l))
      return <ImageIcon className="w-4 h-4 text-amber-500" />;
    return <FileText className="w-4 h-4 text-[var(--accent)]" />;
  };

  return (
    <div className="max-w-5xl mx-auto w-full p-5 sm:p-8 space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight">
          {t(lang, "summarizeFile")}
        </h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Upload PDF, Word (.docx), Excel (.xlsx/.csv), or Images to get instant
          summaries and ask follow-up questions. Costs{" "}
          <strong>{settings.file_credit_cost} credits</strong> per file upload.
        </p>
      </div>

      {/* Upload Box */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
        <input
          type="text"
          value={initialQuestion}
          onChange={(e) => setInitialQuestion(e.target.value)}
          placeholder="Optional: Ask a specific question about the file before uploading (leave blank for full summary)..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)]"
        />

        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.png,.jpg,.jpeg,.webp"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="w-full py-8 px-4 rounded-xl border-2 border-dashed border-[var(--border-strong)] hover:border-[var(--accent)] bg-[var(--bg-app)] transition flex flex-col items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {uploading ? (
            <>
              <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
              <span className="text-sm font-medium">
                Extracting text & generating AI summary...
              </span>
            </>
          ) : (
            <>
              <Upload className="w-7 h-7 text-[var(--accent)]" />
              <span className="text-sm font-semibold">
                {t(lang, "uploadFile")}
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                PDF, Word (.docx), Excel (.xlsx, .xls, .csv), Images · Max 15 MB
              </span>
            </>
          )}
        </button>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs">
            {error}
          </div>
        )}
      </div>

      {/* Files List & Analysis View */}
      {files.length > 0 && (
        <div className="grid lg:grid-cols-3 gap-5">
          {/* Sidebar list */}
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Your Documents ({files.length})
            </div>
            <div className="divide-y divide-[var(--border-subtle)] max-h-[420px] overflow-y-auto">
              {files.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setSelectedFile(f);
                    setFollowUpAnswer("");
                  }}
                  className={`w-full px-4 py-3 text-left flex items-center gap-2.5 transition cursor-pointer ${
                    selectedFile?.id === f.id
                      ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      : "hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {getIcon(f.file_name)}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">
                      {f.file_name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {(f.file_size / 1024).toFixed(1)} KB
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Summary + Q&A */}
          {selectedFile && (
            <div className="lg:col-span-2 space-y-4">
              <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                  <span className="truncate">{selectedFile.file_name}</span>
                </div>
                <div className="pt-1 border-t border-[var(--border-subtle)]">
                  <MarkdownRenderer content={selectedFile.summary} />
                </div>
              </div>

              {/* Follow-up Question */}
              <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Ask a question about this file ({settings.chat_credit_cost} credit)
                </h3>
                <form onSubmit={handleAskFollowUp} className="flex gap-2">
                  <input
                    type="text"
                    value={followUp}
                    onChange={(e) => setFollowUp(e.target.value)}
                    placeholder="e.g., What are the main financial figures or deadlines?"
                    className="flex-1 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={asking || !followUp.trim()}
                    className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {asking ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Ask</span>
                  </button>
                </form>

                {followUpAnswer && (
                  <div className="pt-3 border-t border-[var(--border-subtle)]">
                    <MarkdownRenderer content={followUpAnswer} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
