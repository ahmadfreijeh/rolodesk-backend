# T006: Testing with Vitest and Supertest

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Most of the risk in the backend is in its business rules: compliance, restricted companies, the call budget, billable time rounding and pipeline moves (PRDs 02 to 04). The layered structure (T001) keeps those rules in services, apart from HTTP and Prisma. We needed a test setup that gives fast feedback while developing.

## Decision

Use **Vitest** as the test runner. For now, tests cover two areas:

- **Service unit tests.** Business rules are tested with repositories mocked.
- **API tests with Supertest.** HTTP requests go through routes, auth, the role check and Zod validation.

We'll add more kinds of tests later.

## Why

- **The rules are the risk.** Bugs in compliance, budget, billing or pipeline rules would hurt most, so tests focus there.
- **Fast feedback.** Tests run quickly while developing.
- **Familiar.** We already know these tools.

## Alternatives considered

- **Jest.** It needs extra setup for TypeScript and ES modules. Vitest handles both without that setup.

## Trade-offs

- Mocked repositories don't catch mistakes in Prisma queries or database constraints. There are no tests against a real Postgres yet.
- The daily job isn't covered on its own. Its rules are tested only through the services it calls.
- Mocks have to be kept in step with the repository methods they replace.
