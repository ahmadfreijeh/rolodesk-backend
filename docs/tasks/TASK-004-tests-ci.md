# TASK-004: Tests and CI

- **Status:** To do
- **Depends on:** TASK-002, TASK-003
- **Sources:** [T006](../engineering/tdr/T006-testing-vitest.md), [architecture.md](../engineering/architecture.md#folder-layout), [T008](../engineering/tdr/T008-runtime-tooling.md)

## What

Vitest and Supertest running with `npm test`, API tests for the app from TASK-003, and a GitHub Actions workflow that runs lint, typecheck, tests and build.

## Why

`implement-task`, `task-tests` and `finalize` all rely on `npm test` and CI. T006 sets service unit tests and Supertest API tests as the two kinds of test.

## How

**Test setup with Vitest and Supertest**

- Install Vitest, Supertest and `@types/supertest` as dev dependencies.
- `vitest.config.ts`: tests in `tests/**/*.test.ts`, Node environment.
- Tests use the app from `src/app.ts` with Supertest; no port is opened.
- Tests run without a `.env`: set the config values they need in the Vitest setup.
- One API test in `tests/api/` that checks any response has an `X-Request-Id` header, and that a sent `X-Request-Id` comes back unchanged.
- API tests for TASK-003: `tests/api/health.test.ts` (`GET /health` returns 200 `{ "status": "ok" }` with no cookie) and an unknown URL returning 404 `NotFound` with the request ID.
- Error handler tests in `tests/api/`, on a test-only Express app that uses `errorHandler` from `src/errors/` and has routes that throw: `RuleBroken` returns 422 in the error shape; `fromZodError` returns 400 `ValidationError` with `issues: [{ path, message }]`; an unknown error returns 500 `InternalError` with a generic message and none of its details. Through `src/app.ts`: malformed JSON and a too-large body return 400 `ValidationError`.
- Log redaction test: `redactSecrets` from `src/lib/logger.ts` hides `password`, `newPassword`, `currentPassword` and `passwordHash` at any depth, in objects and arrays.
- Script: `test` (`vitest run`).

**CI on GitHub Actions**

- `.github/workflows/ci.yml`, on `pull_request` and `push` to `main`.
- One job: checkout, Node 22 with the npm cache, `npm ci` (runs `prisma generate`), `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
- No Postgres or Redis in CI: tests mock repositories (T006).

**Done when:**

- `npm test` runs and passes the example test, and fails when the test is broken.
- a PR runs the workflow and shows each step; a lint error or failing test makes the check fail.

## Decisions

- TASK-003's error handler and log redaction are covered here, not only by manual QA steps.

- Tests in `tests/api/` and `tests/services/` at the root.
- Runs on PRs and on pushes to `main`: lint, typecheck, test, build.

## Open questions

- None

## Groomed

- 2026-12-25: Added error handler and log redaction tests, from grooming TASK-003 (its Done when could only be checked with temporary routes).
