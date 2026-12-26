"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { t } from "@/lib/i18n";
import type { AppSettings, GeneratedImage, LanguageCode } from "@/lib/types";

const STYLES = [
  { id: "photorealistic", label: "Photorealistic" },
  { id: "cinematic", label: "Cinematic" },
  { id: "digital-art", label: "Digital Art" },
  { id: "anime", label: "Anime" },
  { id: "minimalist", label: "Minimalist" },
  { id: "3d-render", label: "3D Render" },
  { id: "watercolor", label: "Watercolor" },
  { id: "oil-painting", label: "Oil Painting" },
];

const SIZES = [
  { id: "1:1", label: "Square (1:1)" },
  { id: "16:9", label: "Landscape (16:9)" },
  { id: "9:16", label: "Portrait (9:16)" },
  { id: "4:3", label: "Classic (4:3)" },
  { id: "3:4", label: "Poster (3:4)" },
];

interface ImageStudioPanelProps {
  settings: AppSettings;
  lang: LanguageCode;
  onCreditsUpdated: (newBalance: number) => void;
}

export function ImageStudioPanel({
  settings,
  lang,
  onCreditsUpdated,
}: ImageStudioPanelProps) {
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState("photorealistic");
  const [aspectRatio, setAspectRatio] = useState("1:1");
  const [baseImage, setBaseImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [gallery, setGallery] = useState<GeneratedImage[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadGallery = useCallback(async () => {
    setLoadingGallery(true);
    try {
      const res = await fetch("/api/images");
      if (res.ok) {
        const data = await res.json();
        setGallery(data.images || []);
      }
    } finally {
      setLoadingGallery(false);
    }
  }, []);

  useEffect(() => {
    loadGallery();
  }, [loadGallery]);

  const handleUploadBaseImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (PNG, JPG, WebP).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const [prefix, b64] = dataUrl.split(",");
      const mimeMatch = /data:(.*);base64/.exec(prefix || "");
      setBaseImage({
        dataUrl,
        base64: b64 || "",
        mimeType: mimeMatch?.[1] || file.type,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || generating) return;
    setError(null);
    setGenerating(true);

    try {
      const res = await fetch("/api/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          style,
          aspectRatio,
          ...(baseImage
            ? {
                baseImageBase64: baseImage.base64,
                baseImageMimeType: baseImage.mimeType,
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (typeof data.credits === "number") {
        onCreditsUpdated(data.credits);
      }
      if (!res.ok) {
        throw new Error(
          data.refunded
            ? `${data.error} (${data.refunded} credits refunded automatically)`
            : data.error || "Image generation failed"
        );
      }
      setGallery((prev) => [data.image, ...prev]);
      setPrompt("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = (img: GeneratedImage) => {
    const a = document.createElement("a");
    a.href = img.image_url;
    a.download = `kathi-ai-${img.id.slice(0, 8)}.png`;
    a.click();
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/images?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setGallery((prev) => prev.filter((i) => i.id !== id));
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full p-5 sm:p-8 space-y-8">
      <div>
        <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <Wand2 className="w-5 h-5 text-[var(--accent)]" />
          <span>{baseImage ? t(lang, "editImage") : t(lang, "generateImage")}</span>
        </h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Create original visuals from text or upload an image to edit. Costs{" "}
          <strong>{settings.image_credit_cost} credits</strong> per generation.
        </p>
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-5"
      >
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Prompt
          </label>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              baseImage
                ? "Describe how to edit the uploaded image (e.g., 'Change background to sunset beach')..."
                : "Describe the image you want to generate (e.g., 'A serene futuristic library in Hyderabad at golden hour')..."
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-sm focus:outline-none focus:border-[var(--accent)] resize-none"
          />
        </div>

        {/* Optional Reference Image for Editing */}
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleUploadBaseImage}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] text-xs font-medium transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{baseImage ? "Change Source Image" : "Upload Image to Edit (Optional)"}</span>
          </button>

          {baseImage && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] text-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={baseImage.dataUrl}
                alt="Base"
                className="w-8 h-8 rounded object-cover"
              />
              <span className="font-medium">Edit mode active</span>
              <button
                type="button"
                onClick={() => setBaseImage(null)}
                className="p-0.5 hover:text-red-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Style & Aspect Ratio Selectors */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Style Preset
            </label>
            <div className="flex flex-wrap gap-1.5">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStyle(s.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    style === s.id
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)]"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Size / Aspect Ratio
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SIZES.map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  onClick={() => setAspectRatio(sz.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    aspectRatio === sz.id
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)]"
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-[var(--text-muted)]">
            Cost: {settings.image_credit_cost} credits (auto-refunded if generation fails)
          </span>
          <button
            type="submit"
            disabled={generating || !prompt.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>
              {generating
                ? "Generating..."
                : baseImage
                ? t(lang, "editImage")
                : t(lang, "generateImage")}
            </span>
          </button>
        </div>
      </form>

      {/* Personal Gallery */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">{t(lang, "gallery")}</h3>
          <span className="text-xs text-[var(--text-muted)]">
            {gallery.length} saved
          </span>
        </div>

        {loadingGallery ? (
          <div className="p-10 text-center text-sm text-[var(--text-muted)]">
            Loading your gallery...
          </div>
        ) : gallery.length === 0 ? (
          <div className="p-12 rounded-2xl border border-dashed border-[var(--border-strong)] text-center space-y-2">
            <ImageIcon className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
            <p className="text-sm text-[var(--text-muted)]">
              Your generated images will appear here for easy download and editing.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {gallery.map((img) => (
              <div
                key={img.id}
                className="rounded-2xl overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col"
              >
                <div className="aspect-square bg-[var(--bg-subtle)] overflow-hidden relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.image_url}
                    alt={img.prompt}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                    {img.prompt}
                  </p>
                  <div className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {img.style} · {img.aspect_ratio}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDownload(img)}
                        className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
                        title="Download"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(img.id)}
                        className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
