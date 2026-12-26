# TASK-008: Sign-in

- **Status:** Done
- **Depends on:** TASK-007
- **Sources:** [PRD 01](../../prd/01-login-roles-access.md#sign-in), [T009](../../engineering/tdr/T009-jwt-access-token.md), [architecture.md](../../engineering/architecture.md#auth), [T005](../../engineering/tdr/T005-logging-pino.md)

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

## QA

- **Built:**
  - `src/config/index.ts` (`JWT_SECRET`, at least 32 characters), `.env.example`, `tests/setup.ts`
  - `src/lib/jwt.ts` (`sign`, `verify`: HS256, 7 days, claims `sub` and `ver`)
  - `src/repositories/users.repository.ts` (`findActiveUserByEmail`, with role)
  - `src/services/auth.service.ts` (`signIn`, `toAuthUser`)
  - `src/schemas/auth.schema.ts` (`signInBody`)
  - `src/middleware/validate.ts` (`validateBody`: runs a Zod schema on the body, 400 on failure)
  - `src/controllers/auth.controller.ts` (`postLogin`)
  - `src/routes/auth.route.ts`, `src/app.ts` (router registered)
  - `src/types/auth.types.ts`, `src/types/users.types.ts` (`UserWithRole`)
  - `package.json`, `package-lock.json` (`jsonwebtoken`, `@types/jsonwebtoken`)
  - `docs/api/openapi.json`
- **Checks:** lint pass, typecheck pass, tests pass (25: 12 existing, 13 new)
- **Tests written:** `tests/services/auth.service.test.ts` (7), `tests/api/auth-login.test.ts` (6)
- **API file:** added `POST /auth/login` (request, 200, 400, 401, 500), the `AuthUser` schema, the `Auth` tag and the `bearerAuth` security scheme

**Notes**

- `JWT_SECRET` is now required, so the app won't start until your `.env` has one of at least 32 characters (`openssl rand -base64 48`).
- `validateBody` is a new middleware for the Zod step in the route (architecture.md, Request flow). There was none yet; later routes reuse it.
- `verify` in `src/lib/jwt.ts` is not used yet. It throws the `jsonwebtoken` error on a bad token; TASK-009 turns that into a 401.

**Manual test steps**

1. Setup: `.env` has `NODE_ENV=development` and a `JWT_SECRET` of 32+ characters. Run `npm run seed` and note the RA password. Start the app with `npm run dev`.
2. `curl -s -X POST localhost:3000/auth/login -H 'Content-Type: application/json' -d '{"email":"ra@rolodesk.local","password":"<RA password>"}'`. Expect 200 with `token` and `user: { id, email, name: "Seed RA", role: "RA", timeZone: "UTC" }`. No `Set-Cookie` header.
3. Paste the token into jwt.io (or decode the middle part with `base64`). Expect `alg` HS256, `sub` the user's ID, `ver` 0, and `exp` exactly 7 days (604800 s) after `iat`.
4. Same request with `"email":"RA@rolodesk.local"`. Expect 200.
5. Wrong password for `ra@rolodesk.local`. Expect 401 `{"error":{"code":"Unauthorized","message":"Invalid email or password",…}}`.
6. Unknown email `x@rolodesk.local`. Expect the same 401 body, taking about as long as step 5.
7. In psql: `UPDATE users SET deleted_at = now() WHERE email = 'pm@rolodesk.local';`, then sign in as PM with the right password. Expect the same 401. Set `deleted_at` back to `NULL` and expect 200.
8. Body `{"email":"bad","password":""}`. Expect 400 `ValidationError` with issues for `email` and `password`. Body `{}`. Expect 400 with both fields missing.
9. In the app's log, find the line for `/auth/login`. Expect `body.password` to be `"[Redacted]"` and the plain password nowhere in the log.
10. Remove `JWT_SECRET` from `.env`, or set it to `short`, and run `npm run dev`. Expect "Invalid config" naming `JWT_SECRET`. Put it back.
