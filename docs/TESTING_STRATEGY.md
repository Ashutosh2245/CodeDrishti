# Testing Strategy

## Test Pyramids & Locations (`tests/`)

1. **Unit Tests (`tests/unit/`, package `*.test.ts`)** — Vitest + React Testing Library:
   - `code-engine`: AST parsing, loop/function/variable extraction, syntax error handling across Java, Python, C++, JS.
   - `code-engine`: Deterministic complexity heuristics & uncertainty flags.
   - `shared`: Zod schema validation for API contracts and AI structured outputs.
   - `ai-engine`: Prompt builders, provider error handling when keys are missing, LangGraph conditional routing & retry logic (with deterministic mock LLM in unit tests).
   - `frontend`: Component rendering, Monaco workspace state, dry-run playback controls.

2. **Integration Tests (`tests/integration/`)** — Vitest + Supertest:
   - Auth flow: signup, login, refresh rotation, reuse detection, logout, protected route rejection.
   - Projects & history CRUD with tenant isolation (User A cannot read/delete User B's resources).
   - Execution worker & dry-run tracer tests against real language runtimes.

3. **Security Tests (`tests/security/`)**:
   - Infinite loop timeout enforcement.
   - Memory/output limit enforcement.
   - Path traversal / invalid language / oversized payload rejection.
   - Rate-limiting & unauthenticated access checks.

4. **End-to-End Tests (`tests/e2e/`)** — Playwright:
   - Signup -> Login -> Open Code Workspace -> Edit & Run code -> Explain Line -> Dry Run Stepper -> Complexity -> Save Project -> View History.

5. **AI Evaluation Tests (`tests/unit/ai-eval.test.ts`)**:
   - Structured output schema adherence, line-number bounds validation, hallucination guardrails.
