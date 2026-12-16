# API Documentation (REST & WebSocket Contracts)

All endpoints are served under `/api`, validated with Zod, documented via OpenAPI 3.0 at `/api/docs`, and return standardized envelopes:

```json
{ "success": true, "data": { ... } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }
```

## Authentication (`/api/auth`)
- `POST /api/auth/signup` — Register user, hash password with Argon2id, issue access JWT + HttpOnly refresh cookie.
- `POST /api/auth/login` — Verify credentials, issue access JWT + refresh cookie.
- `POST /api/auth/logout` — Revoke refresh token family & clear cookie.
- `POST /api/auth/refresh` — Rotate refresh token (revokes entire family on reuse detection).
- `POST /api/auth/forgot-password` — Generate time-limited reset token.
- `POST /api/auth/reset-password` — Validate reset token & update password hash.

## Users (`/api/users`)
- `GET /api/users/me` — Fetch authenticated user profile & usage summary.
- `PATCH /api/users/me` — Update display name, explanation level, or language mode.
- `GET /api/users/me/stats` — Aggregated dashboard metrics & language breakdown.

## Projects (`/api/projects`)
- `GET /api/projects` — Paginated, searchable list of user projects.
- `POST /api/projects` — Create project with starter files or uploaded files.
- `GET /api/projects/:id` — Fetch project + files (ownership enforced).
- `PATCH /api/projects/:id` — Rename, update metadata, or save files.
- `DELETE /api/projects/:id` — Delete project and cascade files.

## Code Intelligence & Execution (`/api/code`)
- `POST /api/code/parse` — Deterministic Tree-sitter AST, symbols, loops, syntax diagnostics.
- `POST /api/code/analyze` — Full multi-agent pipeline (AST + requested analysis modules).
- `POST /api/code/explain` — Line-by-line or selected-line explanation (`level`, `languageMode`).
- `POST /api/code/execute` — Compile & run in isolated sandbox with `stdin`.
- `POST /api/code/dry-run` — Real debugger/tracer execution returning normalized `ExecutionTrace`.
- `POST /api/code/complexity` — Hybrid AST + AI complexity report with confidence & uncertainty.
- `POST /api/code/optimize` — Generate optimized code + compile/test equivalence validation.
- `POST /api/code/debug` — Diagnostics + AST + trace + root-cause/fix suggestions.

## AI Tutor & Agents (`/api/ai`)
- `POST /api/ai/chat` — Streaming SSE / JSON tutor reply with conversation persistence & selected-line context.
- `POST /api/ai/agents/run` — Execute selective LangGraph workflow with custom task flags.
- `GET /api/ai/conversations` & `GET /api/ai/conversations/:id` — Conversation history.
- `POST /api/ai/dsa` — DSA learning breakdown (brute-force, optimized, dry run, interview questions).
- `POST /api/ai/interview` — Generate tailored interview questions from submitted code.

## History & Reports (`/api/history`)
- `GET /api/history` — Paginated, filterable analysis/execution/optimization history.
- `GET /api/history/:id` — Full saved submission & analysis report.
- `DELETE /api/history/:id` — Delete owned history entry.
- `GET /api/history/:id/export/pdf` — Generate downloadable PDF analysis report.
