# T002: Login with sessions stored in Postgres

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Only internal staff sign in, with email and password (PRD 01). Every request must be checked against the user's role permissions. Role changes must not wait for a token to expire.

## Decision

Use server sessions stored in Postgres.

- On sign-in, the password is checked against a bcrypt hash, a session is saved in Postgres, and its ID is sent in an httpOnly cookie.
- On every request, the session and its user are loaded fresh.
- On sign-out, the session is deleted.

## Why

- **Instant sign-out.** Deleting the session ends access right away.
- **Fresh role on every request.** The user is loaded on each request, so a role change takes effect on the next request.

## Alternatives considered

- **JWT.** Rejected because a token stays valid until it expires, so neither sign-out nor role changes apply right away.
- **Sessions in Redis.** The same model with a different store. We chose Postgres.

## Trade-offs

- Every request does a database lookup for the session and the user.
- Old sessions pile up in Postgres and need cleaning up.
- Cookie-based sessions need CSRF protection on requests that change data.
