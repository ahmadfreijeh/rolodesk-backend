# T009: Login with a JWT access token in the Authorization header

- **Status:** Accepted
- **Date:** 2026-12-25
- **Supersedes:** [T002](T002-sessions-in-postgres.md)

## Context

Only internal staff sign in, with email and password (PRD 01). Every request must be checked against the user's role permissions. Role changes and deleted users must take effect right away, without waiting for a token to expire.

T002 used server sessions in Postgres with a cookie. We are moving to a token the client sends in a header, and dropping the cookie and the `sessions` table.

## Decision

Use one JWT access token, sent in the `Authorization` header. No refresh token for now.

- On sign-in, the password is checked against a bcrypt hash (the `bcrypt` package, cost 12). The server signs a JWT and returns it in the response body. Nothing is saved for the sign-in.
- The client sends it on every request as `Authorization: Bearer <token>`. There is no cookie.
- The token is signed with HS256 using `JWT_SECRET` from config (at least 32 characters), with the `jsonwebtoken` package. Verifying accepts only HS256.
- The token holds `sub` (the user ID), `ver` (the user's `token_version`), `iat` and `exp`. Nothing else: the role is never read from the token.
- A token lasts a fixed 7 days from sign-in. It isn't extended by activity, since idle sign-out isn't in version 1 (PRD 01).
- On every request, the auth step checks the signature and expiry, then loads the user and role fresh from the database. It rejects the token if the user is missing, has `deleted_at` set, or has a `token_version` different from the token's `ver`.
- On sign-out, the user's `token_version` goes up by 1. Every token issued before that is rejected, so the user is signed out on all devices. Changing a password (later) will do the same.

## Why

- **Fresh role and deleted users on every request.** The user is loaded on each request, so a role change or a delete takes effect on the next request, the same as with sessions.
- **Sign-out still works right away.** `token_version` lets the server reject old tokens. It is checked on the user row that is loaded anyway, so it adds no extra query.
- **No session store.** No `sessions` table to clean up, and nothing is written on sign-in.
- **No CSRF.** The browser never adds the header by itself, so cross-site requests can't act as the user.
- **Fixed 7 days.** Staff sign in about once a week, and a stolen token stops working within a week.

## Alternatives considered

- **Sessions in Postgres with a cookie (T002).** Replaced by this record.
- **JWT with no database lookup.** Faster, but role changes, deleted users and sign-out would wait until the token expires.
- **Short access token with a refresh token.** Limits how long a stolen token works, but needs a stored refresh token and a refresh endpoint. It can be added later.
- **A list of revoked tokens.** Signs out one device only, but needs a table and cleanup. `token_version` is simpler.
- **JWT in an httpOnly cookie.** Hidden from page scripts, but brings back CSRF.
- **RS256 (key pair).** Only needed when other services check the token. There is one backend.
- **24 hours or 30 days.** Shorter means more sign-ins; longer leaves a stolen token valid for longer.

## Trade-offs

- Every request still does a database lookup for the user.
- Sign-out ends every sign-in of that user, not just the current device.
- The client must store the token where page scripts can read it, so an XSS bug could steal it. A stolen token works for up to 7 days, unless the user signs out.
- Anyone with `JWT_SECRET` can make valid tokens. Changing it signs everyone out.
- `bcrypt` needs a native build on install.
