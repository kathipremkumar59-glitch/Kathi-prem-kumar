#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/web-app"
if [ ! -d "node_modules" ]; then
  echo "Installing Kathi AI dependencies..."
  npm install
fi
if [ ! -f ".env.local" ]; then
  cp .env.example .env.local
  echo "Created web-app/.env.local — add your API keys there."
fi
echo "Starting Kathi AI v3.0 at http://localhost:3000 ..."
npm run dev
