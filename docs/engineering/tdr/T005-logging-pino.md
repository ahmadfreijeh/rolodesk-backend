# T005: Logging with Pino and pino-http

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

PRD 05 asks that:

- logs are structured, with fixed named fields,
- every request has an ID that appears on all of its log lines and in error messages, and
- passwords never appear in the logs.

## Decision

Use **Pino** for logging and **pino-http** for request logging. pino-http gives each request an ID, which the error handler also puts in error responses (see [architecture.md](../architecture.md)). Password fields are redacted: `password`, `newPassword`, `currentPassword` and `passwordHash` at any depth, plus the `cookie` and `set-cookie` headers, which carry the session ID.

The request ID is taken from the `X-Request-Id` request header if one is sent (for example by a proxy), otherwise a new UUID is made. It is always sent back in the `X-Request-Id` response header.

## Why

- **Structured JSON.** Every line has named fields.
- **Request ID built in.** pino-http adds the request ID to every log line for that request.
- **Redaction.** Fields such as passwords can be hidden from the logs.
- **Fast.** Low overhead.

## Alternatives considered

- **Always generate the request ID.** Simpler, but an ID set by a proxy in front of the app would be lost.

## Trade-offs

- JSON logs are hard to read in a terminal without a tool such as pino-pretty.
- Redaction works only for the field paths we list. A password under a field name we didn't list would still be logged.
- Code outside a request, such as the daily job, doesn't get a request ID on its own.
- A client can send its own `X-Request-Id`, so the ID isn't guaranteed to be unique.

## Changed

- 2026-12-25: The request ID is taken from `X-Request-Id` if sent and always returned in the response header — chosen while planning the scaffolding, so an ID set by a proxy is kept.
- 2026-12-25: Listed the redacted fields, and added the cookie headers because they carry the session ID.
