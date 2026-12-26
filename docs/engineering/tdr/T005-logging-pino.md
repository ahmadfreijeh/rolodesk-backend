# T005: Logging with Pino and pino-http

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

PRD 05 asks that:

- logs are structured, with fixed named fields,
- every request has an ID that appears on all of its log lines and in error messages, and
- passwords never appear in the logs.

## Decision

Use **Pino** for logging and **pino-http** for request logging. pino-http gives each request an ID, which the error handler also puts in error responses (see [architecture.md](../architecture.md)). Password fields are redacted: `password`, `newPassword`, `currentPassword` and `passwordHash` at any depth, plus the `Authorization` header, which carries the access token (T009).

Each request is logged as one line when it finishes, with the parsed request body included. Because Pino's redact paths have no any-depth wildcard, the password keys are hidden by a small walk over the plain objects and arrays in each log line; the `Authorization` header uses a Pino redact path. Requests that end in a 5xx or an error are logged at `error`, with the error and its stack on that same line; the rest at `info`.

The request ID is taken from the `X-Request-Id` request header if one is sent (for example by a proxy), otherwise a new UUID is made. It is always sent back in the `X-Request-Id` response header.

## Why

- **Structured JSON.** Every line has named fields.
- **Request ID built in.** pino-http adds the request ID to every log line for that request.
- **Redaction.** Fields such as passwords can be hidden from the logs.
- **Fast.** Low overhead.

## Alternatives considered

- **Always generate the request ID.** Simpler, but an ID set by a proxy in front of the app would be lost.
- **Log bodies only at `debug`, or not at all.** Less personal data in the logs, but the body of a failed request would be missing when debugging it.

## Trade-offs

- JSON logs are hard to read in a terminal without a tool such as pino-pretty.
- Redaction works only for the key names we list. A password under a key name we didn't list would still be logged.
- Request bodies are logged, so personal data such as emails and names ends up in the logs. Only the listed password keys are hidden.
- Code outside a request, such as the daily job, doesn't get a request ID on its own.
- A client can send its own `X-Request-Id`, so the ID isn't guaranteed to be unique.

## Changed

- 2026-12-25: The request ID is taken from `X-Request-Id` if sent and always returned in the response header — chosen while planning the scaffolding, so an ID set by a proxy is kept.
- 2026-12-25: Listed the redacted fields, and added the cookie headers because they carry the session ID.
- 2026-12-25: Request bodies are logged, password keys are hidden by a walk over each log line at any depth, and 5xx or failed requests log at `error` with the stack on the request's line — decided while building TASK-003, so redaction can be seen working and a failed request stays one log line.
- 2026-12-25: Redact the `Authorization` header in place of the cookie headers, since login moved to a JWT in that header (T009).
- 2026-12-26: Every API error (4xx and 5xx) is also saved to `logs/errors/YYYY-MM-DD.log` with its request and stack, passwords hidden — basic observability, so an error can be debugged later by its request ID.
