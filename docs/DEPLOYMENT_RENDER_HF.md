# Deploying CodeDrishti to Render & Hugging Face Spaces

## 1. Deploy on Render (Single Render Web Service — Recommended)

CodeDrishti serves the built React SPA and the Express REST/WebSocket API from a single **Render Web Service** (`codedrishti`), eliminating cross-domain cookie/CORS issues and keeping everything on one URL.

### Option A: Automatic Blueprint (`render.yaml`)
1. Push your `main` branch to GitHub (`git push origin main`).
2. In [Render Dashboard](https://dashboard.render.com), click **New + → Blueprint** and select **`Ashutosh2245/CodeDrishti`**.
3. Enter your `OPENAI_API_KEY` (or leave blank and set `AI_PROVIDER=gemini` + `GEMINI_API_KEY` later).
4. Click **Apply**. Render provisions PostgreSQL (`codedrishti-db`), Redis (`codedrishti-redis`), and the unified Docker Web Service (`codedrishti`).

### Option B: Manual Render Web Service (**New + → Web Service**)
1. Create a PostgreSQL database in Render (**New + → PostgreSQL**) and copy its **Internal Database URL**.
2. Click **New + → Web Service** and connect **`Ashutosh2245/CodeDrishti`**.
3. Set:
   - **Language / Environment**: **Docker**
   - **Dockerfile Path**: `./docker/backend/Dockerfile`
   - **Health Check Path**: `/api/health`
4. Add Environment Variables:
   - `NODE_ENV=production`
   - `SERVE_FRONTEND=true`
   - `EXECUTION_MODE=local-restricted`
   - `USE_EXECUTION_QUEUE=false`
   - `COOKIE_SECURE=true`
   - `COOKIE_SAME_SITE=lax`
   - `DATABASE_URL=<Internal Database URL>`
   - `JWT_ACCESS_SECRET=<random 64-char secret>`
   - `JWT_REFRESH_SECRET=<random 64-char secret>`
   - `ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`
   - `FRONTEND_URL=https://<your-service>.onrender.com`
   - `AI_PROVIDER=openai` (or `gemini`)
   - `OPENAI_API_KEY=<your key>` (or `GEMINI_API_KEY=<your key>`)

---

## 2. Deploy on Hugging Face Spaces (Docker SDK, Port 7860)

1. Create a Space at https://huggingface.co/new-space (**SDK = Docker**, **Blank**).
2. Add Secrets in Space **Settings → Variables and secrets**:
   - `DATABASE_URL` (e.g., Render External DB URL, Neon, or Supabase)
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`
   - `FRONTEND_URL=https://<username>-codedrishti.hf.space`
   - `AI_PROVIDER=openai` and `OPENAI_API_KEY`
3. Push the `hf-space` branch with `Dockerfile` and `README.md` at root (copied from `docker/huggingface/Dockerfile` and `HUGGINGFACE_README.md`).

---

## 3. Enabling Google Sign-In Later (Optional)

1. Create a Web OAuth 2.0 Client in [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
2. Add redirect URI `https://<your-domain>/api/auth/google/callback`.
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` in Render / HF Space environment settings.
