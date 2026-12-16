# Deploying CodeDrishti to Render, Hugging Face Spaces & Google OAuth Setup

## 1. Google OAuth 2.0 Credentials Setup

1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Configure the **OAuth Consent Screen** (External or Internal) and add scopes `openid`, `email`, `profile`.
3. Click **Create Credentials → OAuth client ID → Web application**.
4. Add **Authorized redirect URIs** for each environment you plan to run:
   - Localhost: `http://localhost:4000/api/auth/google/callback`
   - Render: `https://codedrishti-backend.onrender.com/api/auth/google/callback`
   - Hugging Face Space: `https://<your-username>-codedrishti.hf.space/api/auth/google/callback`
5. Copy `Client ID` (`GOOGLE_CLIENT_ID`) and `Client Secret` (`GOOGLE_CLIENT_SECRET`).

---

## 2. Deploy on Render (Blueprint)

[render.yaml](../render.yaml) provisions:
- `codedrishti-db` (Managed PostgreSQL)
- `codedrishti-redis` (Managed Redis / Key-Value)
- `codedrishti-backend` (Docker Web Service with automatic `prisma migrate deploy`)
- `codedrishti-frontend` (Static React SPA with SPA fallback rewrites)

### Steps
1. Push this repository to GitHub.
2. In Render Dashboard, click **New → Blueprint** and select your GitHub repository.
3. Fill in the prompted secrets (`sync: false` fields in `render.yaml`):
   - `GEMINI_API_KEY` or `OPENAI_API_KEY`
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
4. Verify `FRONTEND_URL` on `codedrishti-backend` matches your Render frontend URL (e.g. `https://codedrishti-frontend.onrender.com`) and `VITE_API_URL` on `codedrishti-frontend` matches your backend `/api` URL (e.g. `https://codedrishti-backend.onrender.com/api`).
5. Because frontend and backend run on separate `*.onrender.com` domains, `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none` are pre-configured in `render.yaml` so refresh cookies work seamlessly.

---

## 3. Deploy on Hugging Face Spaces (Docker SDK)

Hugging Face Spaces exposes a single port (`7860`). [docker/huggingface/Dockerfile](../docker/huggingface/Dockerfile) bundles Nginx + Express backend + React frontend + Java 21, Python 3, GCC/G++, GDB, and Node.js 22 in one container.

### Steps
1. Create a new Space on Hugging Face with **SDK = Docker** (`Blank`).
2. Provision a free PostgreSQL database (e.g. [Neon](https://neon.tech) or [Supabase](https://supabase.com)) because Spaces does not bundle a persistent Postgres server.
3. In your Space's **Settings → Variables and secrets**, add:
   - `DATABASE_URL`
   - `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (64+ chars each)
   - `ENCRYPTION_KEY` (64 hex chars)
   - `FRONTEND_URL=https://<your-space-subdomain>.hf.space`
   - `AI_PROVIDER` (`gemini` or `openai`) and `GEMINI_API_KEY` / `OPENAI_API_KEY`
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL=https://<your-space-subdomain>.hf.space/api/auth/google/callback`
4. Copy [HUGGINGFACE_README.md](../HUGGINGFACE_README.md) to `README.md` (or set `dockerfile_path: docker/huggingface/Dockerfile` in the Space `README.md` YAML frontmatter), or copy `docker/huggingface/Dockerfile` to `Dockerfile` at the Space root, and push to the Hugging Face Space Git remote:
   ```bash
   git remote add hf https://huggingface.co/spaces/<your-username>/codedrishti
   git push hf master:main
   ```
