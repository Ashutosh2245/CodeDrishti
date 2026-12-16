---
title: CodeDrishti
emoji: 🧠
colorFrom: indigo
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
---

# CodeDrishti — Intelligent AI Coding Tutor, Analyzer & Optimizer

This Hugging Face Space runs **CodeDrishti** (Frontend + Express API + Java 21 / Python 3 / GCC C++ / Node.js runtimes) behind Nginx on port `7860`.

## Required Space Secrets (Settings → Variables and secrets)
- `DATABASE_URL`: PostgreSQL connection string (e.g. Neon or Supabase)
- `JWT_ACCESS_SECRET`: 64+ char random string
- `JWT_REFRESH_SECRET`: 64+ char random string
- `ENCRYPTION_KEY`: 64-char hex string
- `FRONTEND_URL`: `https://<your-hf-space-subdomain>.hf.space`
- `AI_PROVIDER`: `gemini` or `openai`
- `GEMINI_API_KEY` or `OPENAI_API_KEY`
- Optional Google Sign-In:
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `GOOGLE_CALLBACK_URL`: `https://<your-hf-space-subdomain>.hf.space/api/auth/google/callback`
