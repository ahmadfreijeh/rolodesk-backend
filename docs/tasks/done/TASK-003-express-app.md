# TASK-003: Express app: logging, errors and health check

- **Status:** Done
- **Depends on:** TASK-001
- **Sources:** [architecture.md](../../engineering/architecture.md#request-flow), [architecture.md](../../engineering/architecture.md#errors), [T003](../../engineering/tdr/T003-core-stack.md), [T005](../../engineering/tdr/T005-logging-pino.md), [PRD 02](../../prd/02-pipeline.md), [PRD 05](../../prd/05-daily-job-logs.md#logs), [PRD 05](../../prd/05-daily-job-logs.md#health-check)

## What

An Express 5 app that logs every request as structured JSON with a request ID, turns every error into the standard error shape, and answers a public `GET /health`.

## Why

PRD 05 needs structured logs, request IDs on every log line and error, no passwords in logs, and a health check. Services throw named errors that one handler turns into responses (architecture.md). Every later route plugs into this app.

## How

Most of this is built. What's left is the body parse errors (the last bullet under "Named errors and the error handler").

**Express app with logging and request IDs (built)**

- Express 5, Pino, pino-http and `@types/express` are installed.
- `src/lib/logger.ts`: a Pino logger using `LOG_LEVEL` from config. `redactSecrets` walks the plain objects and arrays of each log line and hides `password`, `newPassword`, `currentPassword` and `passwordHash` at any depth. The `cookie` and `set-cookie` headers use Pino redact paths. The censor is `[Redacted]` (T005).
- `src/app.ts`: builds and exports the Express app without starting it. pino-http goes first, then `express.json()`, so a body that fails to parse still has a request ID.
- pino-http request ID: the `X-Request-Id` request header if sent, otherwise a new UUID. `X-Request-Id` is set on every response.
- pino-http logs one line per request when it finishes, with the parsed body as `body`. Requests that end in a 5xx or an error log at `error`, the rest at `info`.
- `src/server.ts`: imports the app, listens on `PORT`, and logs `Server started` with the port.

**Named errors and the error handler**

- Built: `src/errors/app-error.ts`, with a base `AppError` (`code`, `status`, `message`) and:
  - `Unauthorized` (401, default "Not signed in")
  - `Forbidden` (403, "Not allowed")
  - `NotFound` (404, "Not found")
  - `Conflict` (409, "Conflict")
  - `RuleBroken` (422, message required)
  - `ValidationError` (400, `issues`, default "Invalid input")
- Built: `src/errors/zod.ts`, with `fromZodError`, which turns a Zod error into a `ValidationError` with `issues: [{ path, message }]` for the route layer to use.
- Built: `src/errors/handler.ts`:
  - `notFoundHandler` comes after all routes and throws `NotFound` with "No route for METHOD path".
  - `errorHandler` is registered last in `app.ts`. An `AppError` returns its status and `{ error: { code, message, requestId } }`, plus `issues` for a `ValidationError`.
  - Any other error returns 500 `{ error: { code: "InternalError", message: "Something went wrong", requestId } }`. The real error goes on `res.err`, so pino-http logs it with its stack on the request's line.
  - `requestId` is the pino-http request ID. `src/errors/index.ts` re-exports all of these.
- Express 5 passes errors thrown in async handlers to the error handler, so no wrapper is needed.
- **To do:** body parse errors from `express.json()` currently fall into the 500 branch. In `errorHandler`, turn them into a 400 `ValidationError`, so the response keeps the standard shape:
  - malformed JSON (`type: 'entity.parse.failed'`) → message "Invalid JSON"
  - a body that is too large (`type: 'entity.too.large'`) → message "Body too large"

**Public health check (built)**

- `src/routes/health.route.ts` (`healthRouter`) and `src/controllers/health.controller.ts` (`getHealth`). No auth, no role check and no Zod, since there is no input.
- It checks only the app itself, not Postgres or Redis (PRD 05).
- It is registered in `app.ts` before the not-found handler.

**Done when:**

- `npm run dev` starts the server. Each request logs one JSON line with its request ID. A sent `X-Request-Id` is reused and returned. A body with `password` at any depth shows it redacted in the log.
- A URL with no route returns 404 `{ error: { code: "NotFound", ... } }` with the request ID.
- A thrown `RuleBroken` returns 422.
- An unknown error returns 500 `InternalError` without its details in the response, and is logged at `error` with its stack.
- Malformed JSON and a too-large body return 400 `ValidationError`, not 500.
- `GET /health` returns 200 `{ "status": "ok" }` with an `X-Request-Id` header, with no cookie sent.
- Automated tests for these come in TASK-004.

## Decisions

- Request ID from `X-Request-Id` if sent, otherwise a UUID. It is always returned in the response header.
- Redact password-like keys at any depth, and the cookie headers.
- Express 5 (T003).
- `app.ts` and `server.ts` are separate, so tests import the app without a port.
- Status mapping and response shape as in [architecture.md](../../engineering/architecture.md#errors).
- Zod issues are an `issues` array of `{ path, message }`.
- Unknown URLs return 404 `NotFound` in the same shape.
- Express 5, so async errors need no wrapper.
- `GET /health` is public and returns `{ "status": "ok" }` (PRD 05 open question 2).
- The parsed request body is added to pino-http's request log line, so redaction applies to it. Personal data in bodies is logged; T005 records this trade-off.
- Password keys are hidden by a recursive walk over plain objects and arrays, since Pino redact paths have no any-depth wildcard. The cookie headers use Pino redact paths.
- The 500 response code is `InternalError`.
- Default messages for the named errors, and the not-found text, are kept as built (see How).
- 5xx and errors log at `error`, the rest at `info`. A 500's error and stack sit on the request's one log line (`res.err`).
- Body parse errors (malformed JSON, too large) return 400 `ValidationError`.
- Tests for the error handler and redaction are in TASK-004.

## Open questions

- None

## Groomed

- 2026-12-25: Malformed JSON or a too-large body returned 500. Now a 400 `ValidationError` (code change left to do; architecture.md updated).
- 2026-12-25: The 500 code was unnamed. Set to `InternalError` (architecture.md updated).
- 2026-12-25: Default error messages and the not-found text were made up during the build. Kept and recorded in How.
- 2026-12-25: Log levels (error for 5xx and errors, info otherwise) and the stack on the request line were not in the task. Kept and recorded (T005 updated).
- 2026-12-25: T005 didn't cover logging bodies or recursive redaction. Updated, with the personal-data trade-off.
- 2026-12-25: The Done when for 422, 500 and redaction could only be checked with temporary routes. Tests added to TASK-004.
- 2026-12-25: How rewritten against the built code. Status moved from QA back to In Progress for the body parse error change. The old QA section was removed; implement-task adds a new one.

## QA

- **Built:**
  - `package.json`, `package-lock.json` (express 5, pino, pino-http, @types/express)
  - `src/lib/logger.ts`
  - `src/errors/app-error.ts`
  - `src/errors/zod.ts`
  - `src/errors/handler.ts` (now also turns body parse errors into 400 `ValidationError`)
  - `src/errors/index.ts`
  - `src/controllers/health.controller.ts`
  - `src/routes/health.route.ts`
  - `src/app.ts`
  - `src/server.ts`
- **Checks:** lint pass, typecheck pass, tests not run (no `test` script yet, see TASK-004)
- **Tests written:** None

**Manual test steps**

1. Setup: `.env` filled in from `.env.example`. Run `npm run dev`. Expect one JSON log line `"msg":"Server started"` with `"port":3000`.
2. `curl -i http://localhost:3000/health` (no cookie). Expect 200, body `{"status":"ok"}`, an `X-Request-Id` header holding a UUID, and one JSON log line whose `req.id` matches it.
3. `curl -i -H 'X-Request-Id: abc-123' -H 'Cookie: sid=secret' http://localhost:3000/health`. Expect the response header `X-Request-Id: abc-123`. In the log, expect `req.id` to be `abc-123` and `req.headers.cookie` to be `"[Redacted]"`.
4. `curl -i -X POST -H 'Content-Type: application/json' -d '{"email":"a@b.c","password":"p","user":{"passwordHash":"h","newPassword":"n","list":[{"currentPassword":"c"}]}}' http://localhost:3000/nope`. Expect 404 `{"error":{"code":"NotFound","message":"No route for POST /nope","requestId":"<same as X-Request-Id>"}}`. In the log line, every password key under `body` should be `"[Redacted]"` and `email` should be shown.
5. `curl -i -X POST -H 'Content-Type: application/json' -d '{bad' http://localhost:3000/health`. Expect 400 `{"error":{"code":"ValidationError","message":"Invalid JSON","requestId":"...","issues":[]}}`, logged at level 30, not 500.
6. Send a JSON body over 100 kB, for example `node -e "console.log(JSON.stringify({a:'x'.repeat(200000)}))" | curl -i -X POST -H 'Content-Type: application/json' --data-binary @- http://localhost:3000/health`. Expect 400 `ValidationError` with message "Body too large".
7. `RuleBroken` → 422: no route throws it yet. Temporarily add `app.get('/rule', () => { throw new RuleBroken('Over budget'); })` before `notFoundHandler` in `src/app.ts` and call it. Expect 422 `{"error":{"code":"RuleBroken","message":"Over budget","requestId":"..."}}`. Remove the route afterwards.
8. Unknown error → 500: add a similar temporary route that throws `new Error('secret detail')`. Expect 500 `{"error":{"code":"InternalError","message":"Something went wrong","requestId":"..."}}` with no "secret detail" in the response, and a log line at level 50 whose `err` has the message and stack. Remove the route afterwards.
9. `ValidationError` through `fromZodError`: in a temporary route, throw `fromZodError(z.object({ budget: z.number() }).safeParse({ budget: 'x' }).error!)`. Expect 400 `ValidationError` with `issues: [{ "path": "budget", "message": "..." }]`. Remove the route afterwards.
