# Security Design

## Threat Model & Mitigations

| Threat | Mitigation |
|---|---|
| Untrusted code RCE / Host escape | Dedicated `execution-service` BullMQ workers spawning non-root, `--network=none`, `--cap-drop=ALL`, resource-capped Docker containers. Backend never `eval`s or spawns user code directly on the API process. |
| Fork bombs / Infinite loops / OOM | `--pids-limit=64`, `--memory=256m`, `--cpus=0.5`, strict process-group timeout killer, output capped at 64 KB, trace steps capped at 500. |
| Secret leakage to sandbox | Sandbox containers receive empty environment (`env -i`) with no backend, DB, Redis, or LLM keys. |
| Password & Token theft | Argon2id password hashing, short-lived JWT access tokens (15m), HttpOnly `SameSite=Lax` Secure refresh cookies with rotation and reuse-detection family revocation. |
| SQL Injection / XSS / CSRF | Prisma parameterized queries, Helmet security headers + CSP, strict CORS origin allowlist, `SameSite` cookies + JSON content-type enforcement, React JSX escaping + sanitized markdown rendering. |
| Unauthorized data access (IDOR) | Every query filters by `req.user.id`; project/submission/conversation ownership verified in service layer. |
| Brute force & API abuse | Express rate limiters (stricter limits on `/api/auth/*`, `/api/code/execute`, and `/api/ai/*`). |
| Prompt injection / AI hallucination | Strict Zod structured schemas, code fenced as untrusted data in prompts, line-number bounds checking, and mandatory sandbox equivalence verification before marking optimizations `VERIFIED`. |
