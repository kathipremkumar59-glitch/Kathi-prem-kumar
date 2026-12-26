@echo off
title Kathi AI v3.0 — Cloud Intelligence Studio
echo ============================================================
echo   Starting Kathi AI v3.0 (Next.js + Tailwind + Supabase)
echo ============================================================
cd /d "%~dp0web-app"
if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
)
if not exist ".env.local" (
  copy .env.example .env.local
  echo Created .env.local from .env.example — add your API keys inside web-app\.env.local
)
echo Launching Kathi AI at http://localhost:3000 ...
start "" "http://localhost:3000"
call npm run dev
