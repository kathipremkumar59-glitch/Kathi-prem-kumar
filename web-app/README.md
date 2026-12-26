# Kathi AI — Cloud AI Web App

Full-stack **Next.js + Tailwind CSS + Supabase** cloud AI web application built for mobile and desktop, integrated into the **Kathi AI** repository (`web-app/`).

## Features Included

1. **Streaming Chat**: Real-time SSE streaming replies, chat history, search, rename, delete, regenerate, code syntax highlighting, and one-click copy buttons.
2. **Image Studio**: Text-to-image generation, image editing (upload base image), 8 style presets, 5 aspect ratios, personal gallery, and download.
3. **File Intelligence**: Upload PDF, Word (`.docx`), Excel (`.xlsx`/`.xls`/`.csv`), and Images — get instant structured summaries and ask follow-up questions.
4. **Live Web Search**: Grounded answers with clickable source links.
5. **Voice**: Speech-to-Text (live mic + server transcription) and Text-to-Speech.
6. **Code Helper**: Dedicated Write, Explain, and Fix code workspace with syntax highlighting.
7. **Multilingual**: Full UI + AI support for **English**, **Telugu (తెలుగు)**, and **Hindi (हिन्दी)**.
8. **Auth**: Email & password sign-in/sign-up, Google OAuth, password reset, and user profile.
9. **Atomic Credits**: Server-side balance check, concurrency-safe deduction (never negative), automatic refund on failure, daily Free refill (`50`/day), Pro monthly quota (`2,000`/month), and full usage history.
10. **Razorpay Payments**: UPI & Cards with server-side HMAC-SHA256 verification, webhook handler, and strict idempotency (never credits twice).
11. **Admin Panel**: Manage users, adjust credits, edit all credit costs/quotas/plans, track payments & AI API costs, switch AI provider, and block abusive users.

---

## Required API Keys

Copy `web-app/.env.example` to `web-app/.env.local` and fill in:

1. **Supabase** (Database, Login, File/Image Storage — free tier at https://supabase.com):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
2. **AI Model Provider** (pick Gemini, OpenAI, or both):
   - `GEMINI_API_KEY` (from https://aistudio.google.com/apikey)
   - `OPENAI_API_KEY` (optional, from https://platform.openai.com/api-keys)
   - `AI_PROVIDER=gemini` (switch to `openai` or `custom` anytime)
3. **Razorpay** (UPI & Cards — from https://dashboard.razorpay.com/app/keys):
   - `RAZORPAY_KEY_ID`
   - `RAZORPAY_KEY_SECRET` (server-only)
   - `RAZORPAY_WEBHOOK_SECRET` (server-only)
4. **Admin & Session**:
   - `ADMIN_EMAILS=your-email@gmail.com`
   - `SESSION_SECRET=<random-32-char-string>`

---

## Simple Deployment Steps (Supabase + Vercel)

1. **Set up Supabase**:
   - Create a free project at https://supabase.com.
   - Open **SQL Editor**, paste the entire contents of `web-app/supabase/schema.sql`, and click **Run**.
   - In **Authentication → Providers**, enable **Email** and **Google** (add redirect URL `https://your-domain.vercel.app/auth/callback`).
2. **Push to GitHub** (already connected to this repo).
3. **Deploy on Vercel**:
   - Go to https://vercel.com/new and import `kathipremkumar59-glitch/Kathi-prem-kumar`.
   - Set **Root Directory** to `web-app`.
   - Paste the environment variables from `.env.example` into Vercel **Environment Variables**.
   - Click **Deploy**.
4. **Configure Razorpay Webhook**:
   - In Razorpay Dashboard → **Settings → Webhooks**, add `https://your-domain.vercel.app/api/payments/webhook`, select `payment.captured` and `order.paid`, and paste the secret into `RAZORPAY_WEBHOOK_SECRET`.
5. **Sign in as Admin**:
   - Sign up using the email you set in `ADMIN_EMAILS` — the **Admin Panel** tab will appear automatically in your sidebar.
