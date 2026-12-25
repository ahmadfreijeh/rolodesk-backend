# T002: Login with sessions stored in Postgres

- **Status:** Superseded by [T009](T009-jwt-access-token.md)
- **Date:** 2026-12-25

## Context

Only internal staff sign in, with email and password (PRD 01). Every request must be checked against the user's role permissions. Role changes must not wait for a token to expire.

## Decision

Use server sessions stored in Postgres.

- On sign-in, the password is checked against a bcrypt hash (the `bcrypt` package, cost 12), a session is saved in Postgres, and its ID is sent in a cookie.
- The cookie is httpOnly and `SameSite=Lax`, and `Secure` when `NODE_ENV` is `production`. There is no CSRF token for now.
- A session lasts a fixed 7 days from sign-in. It isn't extended by activity, since idle sign-out isn't in version 1 (PRD 01).
- On every request, the session and its user are loaded fresh. An expired session is rejected and deleted when it is found.
- On sign-out, the session is deleted.

## Why

- **Instant sign-out.** Deleting the session ends access right away.
- **Fresh role on every request.** The user is loaded on each request, so a role change takes effect on the next request.
- **`SameSite=Lax` covers the basics.** The browser doesn't send the cookie on cross-site form posts or background requests, which blocks the common CSRF attacks without a token.
- **Fixed 7 days.** Staff sign in about once a week, and a stolen cookie stops working within a week.

## Alternatives considered

- **JWT.** Rejected because a token stays valid until it expires, so neither sign-out nor role changes apply right away.
- **Sessions in Redis.** The same model with a different store. We chose Postgres.
- **CSRF token now.** Stronger, but more work for every client. It can be added later.
- **`SameSite=Strict`.** Stricter, but the cookie isn't sent when a user follows a link into the app from elsewhere.
- **`bcryptjs`.** Pure JS with no native build, but slower.
- **24 hours or 30 days.** Shorter means more sign-ins; longer leaves a stolen cookie valid for longer.

## Trade-offs

- Every request does a database lookup for the session and the user.
- Expired sessions are deleted only when they are used again. Sessions nobody comes back to pile up in Postgres and need a cleanup job later.
- Without a CSRF token, protection relies on `SameSite=Lax` and on `GET` requests never changing data.
- `bcrypt` needs a native build on install.

## Changed

- 2026-12-25: Set the session lifetime (fixed 7 days), the cookie settings (httpOnly, `SameSite=Lax`, `Secure` in production, no CSRF token yet), deleting expired sessions when found, and the `bcrypt` package at cost 12 — decided while planning login.
- 2026-12-25: Superseded by T009 (JWT access token in the `Authorization` header). The cookie and the `sessions` table are dropped.
