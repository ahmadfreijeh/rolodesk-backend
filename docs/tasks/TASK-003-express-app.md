# TASK-003: Express app: logging, errors and health check

- **Status:** To do
- **Depends on:** TASK-001
- **Sources:** [architecture.md](../engineering/architecture.md#request-flow), [T005](../engineering/tdr/T005-logging-pino.md), [PRD 05](../prd/05-daily-job-logs.md#logs), [architecture.md](../engineering/architecture.md#errors), [PRD 02](../prd/02-pipeline.md), [PRD 05](../prd/05-daily-job-logs.md#health-check)

## What

An Express 5 app that logs every request as structured JSON with a request ID, turns every error into the standard error shape, and answers a public `GET /health`.

## Why

PRD 05 needs structured logs, request IDs on every log line and error, no passwords in logs, and a health check. Services throw named errors that one handler turns into responses (architecture.md). Every later route plugs into this app.

## How

**Express app with logging and request IDs**

- Install Express 5, Pino and pino-http (and their types).
- `src/lib/logger.ts`: a Pino logger using `LOG_LEVEL` from config. Redact `password`, `newPassword`, `currentPassword` and `passwordHash` at any depth, plus the `cookie` and `set-cookie` headers (T005).
- `src/app.ts`: builds and exports the Express app without starting it, so tests can use it. Adds `express.json()` and pino-http.
- pino-http request ID: use the `X-Request-Id` request header if sent, otherwise a new UUID. Set the `X-Request-Id` response header on every response.
- `src/server.ts`: imports the app and listens on `PORT`, logging the port once it starts.

**Named errors and the error handler**

- `src/errors/`: a base `AppError` with `code`, `status` and `message`, and `Unauthorized` (401), `Forbidden` (403), `NotFound` (404), `Conflict` (409), `RuleBroken` (422) and `ValidationError` (400, with `issues`).
- A helper that turns a Zod error into a `ValidationError` with `issues: [{ path, message }]`, for the route layer to use.
- A not-found handler after all routes: any URL with no route throws `NotFound`.
- The error handler, registered last in `app.ts`:
  - an `AppError` → its status and `{ error: { code, message, requestId } }`, plus `issues` for `ValidationError`
  - anything else → 500 with a generic message, and the real error logged with its stack
  - `requestId` is the pino-http request ID
- Express 5 passes errors thrown in async handlers to the error handler, so no wrapper is needed.

**Public health check**

- `src/routes/health.route.ts` and `src/controllers/health.controller.ts`. No auth, no role check, no Zod (no input).
- It checks only the app itself, not Postgres or Redis (PRD 05).
- Register the route in `app.ts`, before the not-found handler.

**Done when:**

- `npm run dev` starts the server; each request logs one JSON line with its request ID; a sent `X-Request-Id` is reused and returned; a body with `password` shows it redacted in the log.
- a URL with no route returns 404 `{ error: { code: "NotFound", ... } }` with the request ID; a thrown `RuleBroken` returns 422; an unknown error returns 500 without its details in the response.
- `GET /health` returns 200 `{ "status": "ok" }` with an `X-Request-Id` header, with no cookie sent.

## Decisions

- Request ID from `X-Request-Id` if sent, otherwise a UUID; always returned in the response header.
- Redact password-like keys at any depth and the cookie headers.
- Express 5 (T003).
- `app.ts` and `server.ts` are separate so tests import the app without a port.
- Status mapping and response shape as in [architecture.md](../engineering/architecture.md#errors).
- Zod issues as an `issues` array of `{ path, message }`.
- Unknown URLs return 404 `NotFound` in the same shape.
- Express 5, so async errors need no wrapper.
- Public, at `GET /health`, returns `{ "status": "ok" }` (PRD 05 open question 2).

## Open questions

- None
