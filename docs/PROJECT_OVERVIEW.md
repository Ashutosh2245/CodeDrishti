# CodeDrishti — Project Overview

**Tagline:** *"Don't Just Write Code. Understand Every Line."*  
**Alternative:** *"Understand Code. Visualize Logic. Optimize Performance."*

## Product Vision

CodeDrishti is an Agentic AI developer intelligence and programming education platform. Unlike basic code-explanation chatbots, CodeDrishti combines:

1. **Deterministic AST & Static Analysis (`Tree-sitter`)** across Java, Python, C++, and JavaScript.
2. **Isolated Docker Code Compilation & Execution** for Java 21, Python 3, GCC C++, and Node.js.
3. **Real Execution-Based Dry Run Tracing** (not LLM-hallucinated traces) capturing line-by-line steps, variable state mutations (`0 -> 2 -> 6 -> 12`), call stacks, recursion trees, and data structures.
4. **Hybrid Complexity Analysis** combining AST loop/recurrence extraction with AI explanation and explicit uncertainty warnings.
5. **Verified Code Optimization** where original and optimized versions are both compiled, executed on generated edge-case inputs, and compared for semantic equivalence before marking an optimization `Verified`.
6. **Multi-Agent LangGraph Orchestration** coordinating Understanding, Explanation (Beginner/Intermediate/Advanced, English/Hinglish), Dry Run, Complexity, Optimization, Debugging, and Validation agents.
7. **Interactive AI Coding Tutor & DSA Learning Mode** with streaming responses, selected-line context, brute-force vs. optimized comparisons, interview prep, and PDF report export.

## Target Users

- Computer Science students & beginners
- DSA learners & competitive programmers
- Coding interview candidates
- Professional software developers

## Identified Environment Risks & Missing External Credentials

- **LLM API Keys**: `GEMINI_API_KEY` or `OPENAI_API_KEY` must be configured in `.env` for live AI inference. Without a key, the provider abstraction returns an explicit configuration error (`503 AI_PROVIDER_NOT_CONFIGURED`) without fabricating responses.
- **Database & Cache**: Local machine does not have `psql` or `redis-server` installed natively; Docker Compose provisions PostgreSQL 16 and Redis 7, and SQLite/in-memory fallbacks are strictly avoided for production paths (Docker or managed Postgres/Redis URLs are required at runtime, while unit tests mock I/O cleanly and integration tests target test DB/Redis).
- **C++ Toolchain (`gcc`/`g++`/`gdb`)**: Not installed natively on the Windows host; provided inside the `execution-service` Docker sandbox image (`gcc`, `g++`, `gdb`, `openjdk-21`, `python3`, `nodejs`).
- **GitHub OAuth**: `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are optional and required only for repository import in Phase 16.
