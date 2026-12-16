# System Architecture

## High-Level Topology

```text
+-------------------------------------------------------------------+
|                        Frontend (React/Vite)                      |
|  Landing | Auth | Dashboard | 3-Panel Workspace | DSA | History   |
|  Monaco Editor | Dry-Run Visualizer | Streaming AI Tutor (WS/SSE) |
+---------------------------------+---------------------------------+
                                  | HTTPS REST + WebSocket
                                  v
+-------------------------------------------------------------------+
|                      Backend API (Express/TS)                     |
|  Auth (JWT+Rotation) | Rate Limiter | Zod Validation | OpenAPI    |
|  Projects | Code Analysis | History | GitHub OAuth | Usage        |
+-------+-------------------------+-------------------------+-------+
        |                         |                         |
        v                         v                         v
+---------------+       +-------------------+       +---------------+
|  PostgreSQL   |       |    code-engine    |       |   ai-engine   |
|  (Prisma ORM) |       |  Tree-sitter AST  |       |  LangGraph.js |
+---------------+       |  Static Analyzers |       |  Multi-Agent  |
                        +-------------------+       +-------+-------+
                                                            |
                                                            v
+-------------------------------------------------------------------+
|                   Redis + BullMQ Job Queue                        |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|                Execution Service (Isolated Workers)               |
|  Docker Sandbox Runner (No Net, Non-Root, CPU/RAM/PIDs Quotas)    |
|  Java 21 (JDI) | Python 3 (sys.settrace) | C++ (GDB/MI) | Node    |
+-------------------------------------------------------------------+
```

## Monorepo Package Boundaries

| Package | Responsibility | External Dependencies |
|---|---|---|
| `@codedrishti/shared` | Shared TypeScript types, Zod schemas, `ExecutionTrace`, `ASTSummary`, API DTOs | `zod` |
| `@codedrishti/code-engine` | Tree-sitter parsers, AST normalizer, static diagnostics, complexity heuristics | `tree-sitter`, language grammars |
| `@codedrishti/ai-engine` | LangGraph workflow, specialized agents, provider abstraction, token tracking | `@langchain/langgraph`, `@google/generative-ai`, `openai` |
| `@codedrishti/execution-service` | BullMQ consumer, Docker sandbox manager, language runners & trace collectors | `bullmq`, `ioredis`, Docker CLI/API |
| `@codedrishti/backend` | Express HTTP/WS server, Prisma client, Auth, RBAC/ownership, Swagger | `express`, `@prisma/client`, `argon2`, `jsonwebtoken` |
| `@codedrishti/frontend` | React SPA, Monaco Editor, execution visualizer, Zustand + TanStack Query | `react`, `@monaco-editor/react`, `framer-motion` |

## Data Flow: Code Analysis & Dry Run

1. User edits code in Monaco Editor and triggers **Run**, **Dry Run**, or **Analyze**.
2. `frontend` sends authenticated request to `backend` (`/api/code/execute`, `/api/code/dry-run`, or `/api/code/analyze`).
3. `backend` validates payload with Zod, runs `code-engine` AST parser synchronously (<50ms) to verify structure and extract symbols/locations.
4. Execution or Dry Run jobs are pushed to BullMQ; `execution-service` spawns an isolated container (no network, non-root UID, memory/CPU/timeout caps) to compile, run, or trace execution.
5. `ai-engine` receives the real AST summary, compiler/runtime diagnostics, and optional execution trace to run only the required LangGraph agents in parallel.
6. Results are persisted in PostgreSQL via Prisma (deduplicating identical trace hashes where applicable) and returned/streamed to the client.
