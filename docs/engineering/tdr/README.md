# Technical decision records (TDRs)

One file per decision, numbered T001, T002 and so on. Each record covers the context, what we chose, why, what else we looked at, and the trade-offs.

| Record | Decision | Status |
|---|---|---|
| [T001](T001-layered-architecture.md) | Layered structure: route, validation, controller, service, repository | Accepted |
| [T002](T002-sessions-in-postgres.md) | Login with sessions stored in Postgres, 7-day `SameSite=Lax` cookie | Superseded by T009 |
| [T003](T003-core-stack.md) | Core stack: TypeScript, Express 5, Postgres, Prisma, Zod | Accepted |
| [T004](T004-daily-job-bullmq.md) | Daily job with BullMQ and Redis, worker in its own process | Accepted |
| [T005](T005-logging-pino.md) | Logging with Pino and pino-http, request ID from `X-Request-Id` | Accepted |
| [T006](T006-testing-vitest.md) | Testing with Vitest and Supertest | Accepted |
| [T007](T007-soft-delete.md) | Soft delete, no hard deletes | Accepted |
| [T008](T008-runtime-tooling.md) | Runtime and tooling: Node 22 ESM, npm, ESLint + Prettier | Accepted |
| [T009](T009-jwt-access-token.md) | Login with a 7-day JWT access token in the `Authorization` header, user loaded on every request | Accepted |
| [T010](T010-import-staging-table.md) | Import the old CRM through the `import_rows` staging table: stage, analyse, fix, import; guesses accepted or rejected by type or row | Accepted |

## Adding a record

1. Use the next number, for example `T011-short-name.md`.
2. Use the same sections as the others: Context, Decision, Why, Alternatives considered, Trade-offs.
3. Add a row to the table above.
