# CodeDrishti

> **"Don't Just Write Code. Understand Every Line."**  
> *"Understand Code. Visualize Logic. Optimize Performance."*

CodeDrishti is a production-grade Agentic AI developer intelligence and programming education platform. It combines **Tree-sitter AST parsing**, **isolated Docker code compilation & execution**, **real debugger-backed execution tracing (dry run)**, **hybrid static + AI complexity analysis**, **equivalence-verified code optimization**, and a **LangGraph.js multi-agent coding tutor**.

---

## Features

- **3-Panel Developer IDE (`frontend`)**: Resizable & collapsible panels with Monaco Editor, multi-file explorer, upload/download, auto-save, theme switching, custom `stdin`, and right-click **"Explain This Line"**.
- **Multi-Language Support**: Java 21, Python 3, C++ 20 (GCC), and JavaScript (Node.js).
- **Tree-sitter AST & Static Engine (`code-engine`)**: Real language-aware AST extraction, syntax error location mapping, loop/recursion detection, code quality scoring, and deterministic complexity signals.
- **Isolated Code Execution (`execution-service`)**: BullMQ workers running non-root, `--network=none`, `--cap-drop=ALL`, memory/CPU/PID-capped Docker containers with strict wall-clock timeouts and output truncation.
- **Execution-Based Dry Run Visualizer**: Real step-by-step traces via **Java JDI/JDWP**, **Python `sys.settrace`**, **Node.js Inspector Protocol**, and **C++ GDB/MI** — showing variable history (`0 -> 2 -> 6 -> 12`), call stack frames, and recursion trees.
- **Multi-Agent AI Architecture (`ai-engine`)**: LangGraph.js orchestrator routing Understanding, Explanation (Beginner / Intermediate / Advanced in English or Hinglish), Complexity (with uncertainty warnings), Optimizer (with automated equivalence test verification), Debugging (confirmed vs. logical candidates), and Validation agents.
- **Interactive AI Tutor & DSA Learning Mode**: SSE streaming chat with compact line/function context, 16 DSA topic workspaces, brute-force vs. optimized comparison, interactive pointer visualizer, Interview Mode, GitHub Repo Analyzer, and PDF report export.

---

## Architecture

```text
frontend/           React + TypeScript + Vite + Tailwind + Monaco + Zustand + TanStack Query
backend/            Express + TypeScript + JWT Refresh Rotation + Argon2id + Swagger + SSE/WS
ai-engine/          LangGraph.js multi-agent graph + Gemini / OpenAI-compatible provider layer
code-engine/        web-tree-sitter AST parsers + static complexity & code quality analyzers
execution-service/  BullMQ workers + Docker sandbox runner + JDI/sys.settrace/Inspector/GDB-MI tracers
database/           PostgreSQL + Prisma ORM schema & migrations
shared/             Shared TypeScript types, Zod schemas, starter templates
tests/              Unit, Integration, Security, AI Evaluation & Playwright E2E tests
docker/             Dockerfiles for frontend (Nginx), backend/worker, and multi-runtime sandbox
```

Detailed architecture documents live in `docs/`:
- [PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md)
- [SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md)
- [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md)
- [API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)
- [AI_AGENT_ARCHITECTURE.md](docs/AI_AGENT_ARCHITECTURE.md)
- [EXECUTION_ENGINE.md](docs/EXECUTION_ENGINE.md)
- [SECURITY_DESIGN.md](docs/SECURITY_DESIGN.md)
- [DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md)
- [TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md)

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Monaco Editor, Framer Motion, Zustand, TanStack Query, Lucide Icons, Sonner
- **Backend**: Node.js 22, Express, TypeScript, WebSockets (`ws`), Zod, Helmet, Rate Limiting, Swagger/OpenAPI, PDFKit
- **AI Engine**: LangGraph.js, Google Gemini SDK (`@google/generative-ai`), OpenAI SDK (`openai`)
- **Code Intelligence**: `web-tree-sitter` + `tree-sitter-wasms` (Java, Python, C++, JS)
- **Execution & Queue**: Docker, BullMQ, Redis, OpenJDK 21, Python 3, GCC `g++`, GDB, Node.js
- **Database & Auth**: PostgreSQL 16, Prisma ORM, Argon2id, JWT + HttpOnly rotating refresh cookies

---

## Installation & Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Key environment variables:
- `DATABASE_URL` — PostgreSQL connection string
- `REDIS_URL` — Redis connection string
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` — strong 64+ character secrets
- `AI_PROVIDER` — `gemini` or `openai`
- `GEMINI_API_KEY` or `OPENAI_API_KEY` — real API key for AI agents (without a key, AI routes return `503 AI_PROVIDER_NOT_CONFIGURED` rather than faking responses)
- `EXECUTION_MODE` — `docker` (recommended/production) or `local-restricted` (local dev/tests without Docker daemon)

### 3. Database Setup

```bash
npm run db:generate
npm run db:migrate
```

### 4. Build & Run Locally

```bash
npm run build
npm run dev:backend
npm run dev:frontend
# Optional when USE_EXECUTION_QUEUE=true:
npm run dev:worker
```

Frontend runs on `http://localhost:5173`, Backend API on `http://localhost:4000`, and OpenAPI docs at `http://localhost:4000/api/docs`.

---

## Docker Setup

Build and start the full stack (PostgreSQL, Redis, Sandbox image, Backend, Execution Worker, Frontend):

```bash
docker compose build
docker compose up -d
```

---

## API Overview

- `POST /api/auth/signup`, `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, `/api/auth/forgot-password`, `/api/auth/reset-password`
- `GET / PATCH /api/users/me`, `GET /api/users/me/stats`
- `GET / POST /api/projects`, `GET / PATCH / DELETE /api/projects/:id`
- `POST /api/code/parse`, `/execute`, `/dry-run`, `/explain`, `/complexity`, `/optimize`, `/debug`, `/analyze`, `/compare`
- `POST /api/ai/chat` (SSE streaming), `/agents/run`, `/dsa`, `/interview`, `GET /api/ai/conversations`
- `GET / DELETE /api/history`, `GET /api/history/:id/export/pdf`
- `GET /api/github/status`, `/connect-url`, `/repos`, `POST /api/github/analyze-files`

---

## Testing

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run test:security
npm run test:integration
```

Set `RUN_INTEGRATION_DB=true` with a live test `DATABASE_URL` to execute database-backed integration tests, and run `npx playwright test` for end-to-end tests.

---

## Security Architecture & Known Limitations

- **Untrusted Code Isolation**: In production (`EXECUTION_MODE=docker`), all code compiles and executes inside ephemeral containers with `--network=none`, `--user 65534:65534`, `--read-only`, `--cap-drop=ALL`, `--pids-limit=64`, memory/CPU caps, and wall-clock timeout killers. Only dedicated `execution-service` worker nodes communicate with Docker; user code never sees the Docker socket or backend environment secrets.
- **Local Fallback Limitation**: If `EXECUTION_MODE=local-restricted` is explicitly set for local testing without Docker, processes run in a stripped environment with timeouts/output caps, but without OS container namespaces. Never use `local-restricted` in multi-tenant production.
- **C++ Dry Run**: Requires `g++` and `gdb` (included in `docker/execution/Dockerfile`). On Windows hosts without native GCC/GDB, C++ dry-run reports an explicit limitation unless Docker mode is enabled.
- **AI Keys**: Live AI features require `GEMINI_API_KEY` or `OPENAI_API_KEY`.
