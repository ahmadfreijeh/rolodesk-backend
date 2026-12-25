# T003: Core stack: TypeScript, Express 5, Postgres, Prisma, Zod

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

The CRM stores closely related records: experts, employment history, clients, contacts, projects, pipeline entries, logs and calls (PRDs 02 to 04). Several actions must save things together, such as a pipeline move and its log row. All input from requests must be checked before it is used.

## Decision

- **TypeScript** on Node.js for all backend code.
- **Express 5** for the HTTP server. Errors thrown in async handlers reach the error handler without a wrapper.
- **Postgres** for the database.
- **Prisma** for database access, used only in repositories (T001).
- **Zod** for checking request input in the route layer.

## Why

- **Familiar.** We already know these tools.
- **The data is relational.** The records reference each other, and some writes need transactions, which Postgres handles well.
- **Typed end to end.** TypeScript across the code, with Prisma giving types for the database and Zod giving types for checked input.

## Alternatives considered

None were seriously considered.

## Trade-offs

- Express sets no structure, so we keep our own (T001).
- Prisma makes some complex queries awkward. Those may need raw SQL.
- Database rules are written in Zod schemas and again in the Prisma schema. The two must be kept in step.

## Changed

- 2026-12-25: Pinned Express to version 5 — chosen while planning the scaffolding, so async errors reach the error handler without a wrapper.
