# Database Schema Design (PostgreSQL + Prisma)

## Entity-Relationship Overview

```text
User 1---* RefreshToken
User 1---* Project 1---* CodeFile
User 1---* CodeSubmission 1---* Analysis
Project 1---* CodeSubmission
CodeSubmission 1---* Execution 0---1 ExecutionTrace
CodeSubmission 1---* Optimization
CodeSubmission 1---* DebugReport
User 1---* Conversation 1---* Message
Project 0---* Conversation
User 1---* UsageRecord
User 1---* AuditLog
```

## Core Models

- **User**: `id`, `email` (unique), `passwordHash` (Argon2id), `name`, `role`, `preferredMode` (`BEGINNER`/`INTERMEDIATE`/`ADVANCED`), `preferredLanguage` (`EN`/`HINGLISH`), `githubTokenEncrypted`, `createdAt`, `updatedAt`.
- **RefreshToken**: `id`, `userId`, `tokenHash` (unique), `familyId`, `expiresAt`, `revokedAt`, `createdAt` — supports refresh token rotation & reuse detection.
- **PasswordResetToken**: `id`, `userId`, `tokenHash`, `expiresAt`, `usedAt`.
- **Project**: `id`, `userId`, `title`, `description`, `language`, `githubRepo`, `createdAt`, `updatedAt`.
- **CodeFile**: `id`, `projectId`, `name`, `path`, `language`, `content`, `isEntrypoint`, `createdAt`, `updatedAt`.
- **CodeSubmission**: `id`, `userId`, `projectId` (optional), `language`, `codeHash` (SHA-256), `sourceCode`, `stdin`, `astJson`, `createdAt`.
- **Analysis**: `id`, `submissionId`, `userId`, `level`, `languageMode`, `summary`, `lineExplanationsJson`, `complexityJson`, `qualityScoreJson`, `agentMetricsJson`, `createdAt`.
- **Execution**: `id`, `submissionId`, `userId`, `status`, `stdout`, `stderr`, `compileOutput`, `exitCode`, `durationMs`, `memoryKb`, `timedOut`, `createdAt`.
- **ExecutionTrace**: `id`, `executionId` (unique), `traceHash`, `stepCount`, `stepsJson`, `truncated`, `createdAt`. (Deduplicated by `traceHash` check before saving duplicate trace payloads.)
- **Optimization**: `id`, `submissionId`, `userId`, `originalComplexity`, `optimizedComplexity`, `originalSpace`, `optimizedSpace`, `optimizedCode`, `tradeoffsJson`, `validationStatus` (`VERIFIED` | `PARTIALLY_VERIFIED` | `NOT_VERIFIED`), `testResultsJson`, `createdAt`.
- **DebugReport**: `id`, `submissionId`, `userId`, `issuesJson`, `fixedCode`, `summary`, `createdAt`.
- **Conversation**: `id`, `userId`, `projectId` (optional), `submissionId` (optional), `title`, `mode`, `languageMode`, `createdAt`, `updatedAt`.
- **Message**: `id`, `conversationId`, `role` (`USER` | `ASSISTANT` | `SYSTEM`), `content`, `selectedLine`, `contextSnippet`, `tokenUsage`, `createdAt`.
- **UsageRecord**: `id`, `userId`, `actionType`, `language`, `tokensUsed`, `executionMs`, `metadataJson`, `createdAt`.
- **AuditLog**: `id`, `userId` (optional), `event`, `ipAddress`, `userAgent`, `detailsJson`, `createdAt`.

## Indexing & Ownership

- All user-owned tables carry `userId` indexed alongside `createdAt DESC` for paginated history queries.
- Every read/update/delete service checks `where: { id, userId }` (or joins through owned `Project`/`Submission`) to enforce strict tenant isolation.
