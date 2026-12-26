# KATHI AI v2.0 (JARVIS X2)

**Complete Cloud AI + Google Gemini AI + OpenAI Ecosystem** built with the **5 Production System Design Safeguards** so your app stays fast, resilient, and safe 24/7 (even at 2:00 AM).

## Architecture

- **`backend/`** — Node.js + TypeScript Cloud AI Gateway & System Design Server
- **`web/`** — Kathi AI v2.0 Cyber-Glass Web HUD Dashboard (served automatically by `backend/` at `/`)
- **`android/`** — Kathi AI // Jarvis X2 v2.0.0 Android Jetpack Compose App (`com.kathi.jarvisx1`)

---

## 5 Production System Design Safeguards

| # | Pillar | What It Protects | Implementation |
|---|---|---|---|
| **1** | **Structured Diary Logging** | Captures exact timestamp, component, and `file:line` source trace for every bug & event, with automatic secret redaction. | `backend/src/core/logger.ts` (`data/logs/diary.jsonl`) & `android/.../core/DiaryLogger.kt` |
| **2** | **Rate Limiting Gatekeeper** | Token-Bucket gatekeeper allows configured requests/sec (default `100/s`) and throttles traffic spikes (`1,000 req/s`) with HTTP `429` + `Retry-After` so the server never crashes. | `backend/src/core/rateLimiter.ts` & `android/.../core/RateLimiter.kt` |
| **3** | **24/7 Monitoring & Alerts** | Tracks CPU, RAM, error rate, and p50/p95 response latency in real time and fires instant webhook / Android phone notifications before users complain. | `backend/src/core/monitor.ts` & `android/.../core/SystemMonitor.kt` |
| **4** | **Automated Backup & Restore** | Creates SHA-256 verified JSON snapshots on startup, on schedule, and on demand, enabling 1-click disaster recovery if the DB crashes or is accidentally wiped. | `backend/src/core/backup.ts` & `android/.../core/BackupManager.kt` |
| **5** | **Environment Variables (`.env`)** | Zero API keys or passwords in source code or GitHub. Uses `.env` / `local.properties` + masked UI secret vaults. | `backend/src/config/env.ts`, `.env.example`, `.gitignore` & `android/.../core/SecureEnvVault.kt` |

---

## Full AI Capabilities Integrated

- **Google Gemini AI (`@google/genai` Interactions API)**
  - Models: `gemini-helium`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`
  - Capabilities: Streaming chat, Vision (image analysis), Google Search Grounding, Nano Banana 2.1 Image Generation, Gemini 3.8 Flash TTS
- **OpenAI (`openai` SDK)**
  - Models: `gpt-4o-mini`, `gpt-4o`, `gpt-4.1`, `o3-mini`
  - Capabilities: Streaming chat, Vision, GPT Image 1 generation, OpenAI TTS-1 voice synthesis
- **Cloud AI Multi-Provider Orchestrator**
  - Supports any OpenAI-compatible Cloud AI endpoint (OpenRouter, Vertex AI, Azure OpenAI, Groq, vLLM, Ollama)
  - Automatic zero-downtime failover: `Gemini -> OpenAI -> Cloud AI -> Resilient Local Shield`

---

## Quick Start

### 1. Cloud AI Backend + Web HUD Dashboard
```bash
cp .env.example .env
# Add your GEMINI_API_KEY and/or OPENAI_API_KEY in .env

cd backend
npm install
npm run build
npm start
# Open http://localhost:8787
```

### 2. Android App (Kathi AI v2.0 APK)
```bash
cd android
gradle assembleDebug
# Output APK: android/app/build/outputs/apk/debug/app-debug.apk
```
