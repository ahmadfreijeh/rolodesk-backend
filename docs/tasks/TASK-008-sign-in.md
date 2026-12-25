# TASK-008: Sign-in

- **Status:** To do
- **Depends on:** TASK-007
- **Sources:** [PRD 01](../prd/01-login-roles-access.md#sign-in), [T009](../engineering/tdr/T009-jwt-access-token.md), [architecture.md](../engineering/architecture.md#auth), [T005](../engineering/tdr/T005-logging-pino.md)

## What

`POST /auth/login` checks an email and password and returns a JWT access token with the user.

## Why

Staff sign in with email and password (PRD 01). Every other auth step needs a token to check.

## How

- **Config:** add `JWT_SECRET` (string, at least 32 characters) to `src/config/` and `.env.example`. Set a test value in `tests/setup.ts`.
- **Token helper:** `src/lib/jwt.ts` with `sign({ userId, tokenVersion })` and `verify(token)`, using the `jsonwebtoken` package: HS256, `expiresIn` 7 days, claims `sub` and `ver`. `verify` accepts only HS256 (T009).
- **Route:** `src/routes/auth.route.ts`, `POST /auth/login`. No auth step (the user isn't signed in yet).
- **Zod:** `src/schemas/auth.schema.ts`, body `{ email, password }`: email must be a valid email, password a non-empty string.
- **Controller:** `auth.controller.ts` passes the input to the service and returns 200 with `{ token, user: { id, email, name, role, timeZone } }`. No cookie.
- **Service:** `auth.service.ts`:
  - Finds the active user by email, ignoring case, leaving out deleted users (T007).
  - Checks the password with the helper from TASK-007. When no user is found, it still runs a bcrypt check, so a missing email takes as long as a wrong password.
  - A missing user, a deleted user or a wrong password all throw `Unauthorized` with "Invalid email or password" (401).
  - Signs a token with the user's ID and `token_version`. Nothing is saved.
- **Repository:** `users.repository.ts` (find active user by email, with role).
- **Logs:** the `password` key and the `Authorization` header are already redacted (T005). Check that they are. The token in the response body is not logged, since only request bodies are.

**Done when:**

- With a seeded account, `POST /auth/login` returns 200 with a token, the user and role. The token decodes to `sub` = user ID, `ver` = `token_version`, and `exp` 7 days after `iat`.
- Email in another case (`RA@rolodesk.local`) also works.
- A wrong password, an unknown email and a deleted user each return 401 with the same body.
- A missing or badly formed email returns 400 with field issues.
- The app refuses to start without `JWT_SECRET` or with one shorter than 32 characters.
- The request's log line shows the password as redacted.

## Decisions

- Same 401 "Invalid email or password" for a wrong email, a wrong password and a deleted user.
- JWT access token in the response body, sent back by the client in the `Authorization` header. No cookie, no refresh token (T009).
- HS256 with `JWT_SECRET`, `jsonwebtoken` package, fixed 7 days.

## Open questions

- None
