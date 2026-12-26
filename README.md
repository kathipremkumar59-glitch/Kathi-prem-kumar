# KATHI AI v3.0 — Cloud Intelligence Studio

**Full-Stack Cloud AI Ecosystem** combining **Google Gemini**, **OpenAI**, and **Cloud AI** (OpenRouter / Groq / DeepSeek / Claude / Llama / Qwen / Mistral) with Next.js + Tailwind CSS + Supabase + Razorpay + 5 Production System Design Safeguards.

## Architecture

- **`web-app/`** — **Kathi AI v3.0 Full-Stack Cloud Web App** (Next.js App Router, Tailwind CSS, Supabase Auth/DB/Storage, Razorpay UPI/Cards, Atomic Credits, Admin Panel, Streaming Chat, Image Studio, PDF/Word/Excel Files, Web Search, Voice STT/TTS, Code Helper, English/Telugu/Hindi)
- **`backend/`** — Node.js + TypeScript Cloud AI Gateway & 5 System Design Safeguards Server
- **`web/`** — Lightweight Cyber-Glass HUD served by `backend/`
- **`android/`** — Kathi AI // Jarvis X2 Android Jetpack Compose App (`com.kathi.jarvisx1`)

---

## All 17 Integrated AI Models (Smart Routing + Automatic Failover)

- **Google Gemini (`@google/genai`)**: `gemini-helium`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`, `gemma-4-31b-it`, `gemini-nano-banana-2.1` (Image Gen/Edit), `gemini-3.8-flash-lite-tts` (TTS), `gemini-transcribe-1` (STT)
- **OpenAI (`openai`)**: `gpt-4.1`, `gpt-4.1-mini`, `gpt-4o`, `gpt-4o-mini`, `o4-mini`, `o3-mini`, `gpt-image-1`, `tts-1`, `whisper-1`
- **Cloud AI (OpenRouter / Groq / DeepSeek / Claude / Llama / Qwen / Mistral)**: `anthropic/claude-3.7-sonnet`, `deepseek/deepseek-r1`, `deepseek/deepseek-chat`, `meta-llama/llama-3.3-70b-instruct`, `qwen/qwen-2.5-coder-32b-instruct`, `mistralai/mistral-large`

---

## 1-Click Desktop Quick Start

1. Pull the latest code on your desktop:
   ```bash
   git pull origin main
   ```
2. Run the 1-click launcher:
   - **Windows**: Double-click `start-kathi-ai.bat`
   - **Mac / Linux**: Run `chmod +x start-kathi-ai.sh && ./start-kathi-ai.sh`
3. Add your keys to `web-app/.env.local` (see `web-app/README.md` for full Supabase, Gemini, OpenAI, and Razorpay setup).
