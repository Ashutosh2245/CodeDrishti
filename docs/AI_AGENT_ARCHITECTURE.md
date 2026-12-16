# AI Agent Architecture (LangGraph.js)

## Multi-Agent Graph Topology

```text
                    [User Request + Code + AST + Trace]
                                     |
                                     v
                           [Orchestrator Agent]
                      (Intent & Routing Classification)
                                     |
                                     v
                        [Code Understanding Agent]
                     (AST + Symbol Graph + Semantics)
                                     |
        +-------------+--------------+--------------+-------------+
        |             |              |              |             |
        v             v              v              v             v
  [Explanation]  [Complexity]   [Debugging]    [Dry Run]    [Optimizer]
   (Conditional) (Conditional)  (Conditional) (Analysis)   (Conditional)
        |             |              |              |             |
        +-------------+--------------+--------------+-------------+
                                     |
                                     v
                            [Validation Agent]
         (Schema Verification, Line-Number Audit, Optimizer Equivalence)
                                     |
                                     v
                             [Final Response]
```

## Routing & Reliability Controls

1. **Conditional Routing**: Only requested or relevant specialist nodes run (e.g., `explain` skips `optimizer`).
2. **Typed Shared State (`CodeDrishtiGraphState`)**: Carries `sourceCode`, `language`, `astSummary`, `executionResult`, `executionTrace`, `requestedTasks`, `agentStatuses`, `tokenUsage`, `retryCount`, `errors`, and typed agent outputs.
3. **Loop Prevention**: Hard `MAX_RETRIES = 2` per node and deterministic DAG edges prevent infinite cycles.
4. **Provider Abstraction**: `LLMProvider` interface supports Google Gemini (`@google/generative-ai`) and OpenAI-compatible APIs (`openai`), selected by `AI_PROVIDER` env var.
5. **Structured JSON + Zod**: Every agent validates LLM responses against strict Zod schemas and repairs or surfaces explicit validation errors rather than passing malformed data.
6. **Zero Hallucinated Behavior**: Explanations must map to existing source lines (`1..lineCount`); complexity reports must cite AST loop/recursion evidence and flag uncertainty when undecidable; optimizations remain `NOT_VERIFIED` until the sandbox test harness verifies equivalence.
