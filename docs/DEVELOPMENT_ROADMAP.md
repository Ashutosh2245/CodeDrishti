# Development Roadmap

1. **Phase 0**: Repository inspection, architecture, documentation, risk audit.
2. **Phase 1**: Monorepo workspace (`npm workspaces`), `@codedrishti/shared`, `@codedrishti/database` (Prisma schema), `.env.example`, lint/tsconfig base.
3. **Phase 2**: Frontend shell (Tailwind, dark IDE theme, Framer Motion, Landing page, responsive Layout, UI primitives).
4. **Phase 3**: Authentication & user management (Argon2id, JWT + refresh rotation, `/api/auth/*`, `/api/users/*`, Login/Signup/Forgot/Reset UI).
5. **Phase 4**: Monaco Editor & project/file management (`/api/projects/*`, starter templates, multi-file explorer, auto-save, upload/download).
6. **Phase 5**: Tree-sitter AST & static code engine (`java`, `python`, `cpp`, `javascript` parsers, symbol/loop/call extraction, syntax error location mapping).
7. **Phase 6**: AI Code Explanation Agent (Beginner/Intermediate/Advanced, English/Hinglish, full + selected-line explanation).
8. **Phase 7**: Secure Code Execution Engine (BullMQ + Docker sandbox runner for Java 21, Python 3, GCC C++, Node.js + custom stdin + limits).
9. **Phase 8**: Execution-based Dry-Run Engine (JDI/JDWP, `sys.settrace`, Node Inspector, GDB/MI + interactive step/timeline/variable/recursion-tree UI).
10. **Phase 9**: Hybrid Complexity Analyzer (AST loop/recurrence extraction + AI reasoning + uncertainty warnings).
11. **Phase 10**: AI Code Optimizer & equivalence validation harness (`Verified` / `Partially Verified` / `Not Verified`).
12. **Phase 11**: AI Debugging Agent (compiler/runtime/AST/trace integration + suggested fixes & diff compare).
13. **Phase 12**: LangGraph.js multi-agent orchestrator with conditional routing, parallel execution, retries, and token tracking.
14. **Phase 13**: Interactive AI Coding Tutor (SSE streaming, conversation persistence, line/function context).
15. **Phase 14**: DSA Learning Mode (topic workspace, brute-force vs optimized, interactive data-structure visualizer, interview follow-ups).
16. **Phase 15**: Persistence, History, Search, Pagination, and Usage Statistics.
17. **Phase 16**: Advanced Features (Code Quality Score, Optimization Playground, GitHub OAuth Repo Analyzer, Interview Mode, PDF Export, Learning Analytics).
18. **Phase 17**: Comprehensive Unit, Integration, E2E, Security & AI Evaluation test suites.
19. **Phase 18**: Dockerfiles, `docker-compose.yml`, GitHub Actions CI/CD, README, and end-to-end verification.
