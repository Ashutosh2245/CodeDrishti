# CodeMind AI — Engineering & Agent Collaboration Guide

> "Don't Just Write Code. Understand Every Line."

## 1. Mission & Architecture Boundaries

CodeMind AI is a modular TypeScript monorepo consisting of independent packages with strict boundaries:

- `frontend/`: React + Vite + TypeScript + Tailwind CSS + shadcn/ui + Monaco Editor + Framer Motion + Zustand + TanStack Query. Never communicates directly with PostgreSQL, Redis, or Docker. All data flows through authenticated REST/WebSocket APIs in `backend/`.
- `backend/`: Express.js + TypeScript REST API, WebSocket gateway, JWT auth with refresh token rotation, rate limiting, Zod validation, Swagger/OpenAPI docs, Prisma data access, and BullMQ job orchestration.
- `ai-engine/`: LangGraph.js multi-agent orchestration, provider abstraction (`Gemini` / `OpenAI`-compatible), strict Zod structured output schemas, prompt templates, and token accounting. Never invents execution results or bypasses deterministic validation.
- `code-engine/`: Tree-sitter AST parsing (`java`, `python`, `cpp`, `javascript`), AST normalization, static analysis, loop/recursion/call extraction, and deterministic complexity heuristics with uncertainty reporting.
- `execution-service/`: BullMQ worker + isolated Docker sandbox runner for Java 21, Python 3, GCC C++, and Node.js JavaScript, plus real execution-based tracing (`JDI/JDWP`, `sys.settrace`, `Node Inspector`, `GDB/MI`) normalized to `ExecutionTrace`.
- `database/`: Prisma schema (`schema.prisma`), migrations, and client exports.

## 2. Engineering Rules

1. **No Fake Data or Simulated Execution**: Every execution, dry-run trace, complexity bound, and optimization verification must come from real parsers, real compilers/runtimes, or real configured LLM providers.
2. **Strict Schema Validation**: All API payloads and AI outputs must be validated with Zod schemas.
3. **Security First**: Untrusted user code must never run inside the backend Node process or with host/secret/network access.
4. **Honesty on Missing Credentials**: If `GEMINI_API_KEY` or `OPENAI_API_KEY` is absent, fail gracefully with clear actionable errors (`AI_PROVIDER_NOT_CONFIGURED`) rather than returning fabricated AI output.
5. **Incremental Verification**: Run typecheck, lint, unit tests, and integration tests at each phase.

## 3. Reusable Engineering Roles & Skills

- **Frontend Engineer**: Owns `frontend/`. Enforces responsive dark IDE design, accessible controls, Monaco state synchronization, and real API bindings.
- **Backend Engineer**: Owns `backend/` & `database/`. Enforces auth middleware, ownership checks, rate limits, Zod validation, and Prisma queries.
- **Compiler / Code Analysis Engineer**: Owns `code-engine/`. Enforces Tree-sitter grammar accuracy, source line mapping, and deterministic AST/complexity extraction.
- **AI Agent Engineer**: Owns `ai-engine/`. Enforces LangGraph state typing, conditional routing, structured JSON schemas, and anti-hallucination validation.
- **Execution & Security Engineer**: Owns `execution-service/` & `docker/`. Enforces non-root sandbox containers, resource limits, timeout cleanup, and debugger trace fidelity.
- **QA & DevOps Engineer**: Owns `tests/` & `.github/workflows/`. Enforces unit, integration, E2E, security, and CI pipeline checks.

## 4. Development Checklist

- [x] Phase 0: Repository inspection, architecture, and documentation
- [x] Phase 1: Project foundation and monorepo setup
- [x] Phase 2: Professional frontend shell and landing/UI foundation
- [x] Phase 3: Authentication and user management
- [x] Phase 4: Monaco Editor and code project management
- [x] Phase 5: Tree-sitter and AST engine
- [x] Phase 6: AI Code Explanation Agent
- [x] Phase 7: Secure code execution engine
- [x] Phase 8: Execution-based dry-run engine
- [x] Phase 9: Hybrid Complexity Analyzer
- [x] Phase 10: AI Code Optimizer & verification harness
- [x] Phase 11: AI Debugging Agent
- [x] Phase 12: LangGraph multi-agent orchestration
- [x] Phase 13: Interactive AI Coding Tutor (streaming + history)
- [x] Phase 14: DSA Learning Mode
- [x] Phase 15: Database persistence & history management
- [x] Phase 16: Advanced features (Code Quality Score, Optimization Playground, GitHub Integration, Interview Mode, PDF Export, Learning Analytics)
- [x] Phase 17: Testing, security, and performance audits (unit, frontend, security & API route tests passing; live DB/Docker/E2E pending external services)
- [x] Phase 18: Docker, CI/CD, and deployment configuration (Dockerfiles, Compose, GitHub Actions, README)
