# TASK-011: Role check on routes

- **Status:** Done
- **Depends on:** TASK-009
- **Sources:** [PRD 01](../../prd/01-login-roles-access.md), [architecture.md](../../engineering/architecture.md), [T001](../../engineering/tdr/T001-layered-architecture.md)

## What

A `requireRole(...roles)` middleware that routes put after `requireAuth`. It lets a request through only if the user's role is in the list.

## Why

The server must reject any request the user's role isn't allowed to make, even if the screen was bypassed (PRD 01). Every route in PRD 02 and 03 needs this check. `role_permissions` comes later, so this is the role check for now (architecture.md, Request flow).

## How

- `src/middleware/require-role.ts`: `requireRole(...roles)` reads `req.user.role` from the auth step (TASK-009).
- If the role isn't in the list, it throws `Forbidden` (403).
- It runs after `requireAuth`, so a request with no token still gets 401 first.
- Role names come from one shared constant (RA, PM, CO, Admin), not as strings typed into each route. The type goes in `src/types/`.
- No route uses it yet. Later tasks attach it.
- **Done when:**
  - In a test route guarded by `requireRole('RA')`, an RA gets through, a PM gets 403 and no token gets 401.
  - The 403 body has the usual error shape with the request ID.

## Decisions

- Use simple `requireRole()` for now. `role_permissions` stays in database.md as the target and isn't built in this phase.

## Open questions

- None

## QA

- **Built:**
  - `src/middleware/require-role.ts` (new)
  - `src/types/roles.types.ts` (new: `ROLE_NAMES`, moved from the roles seeder, and `RoleName`)
  - `prisma/seeders/roles.seeder.ts` (imports `ROLE_NAMES` from `src/types/roles.types.ts`)
  - `docs/engineering/architecture.md` (types/ may hold the constant a type is built from)
- **Checks:** lint pass, typecheck pass, tests pass (existing suite; none added)
- **Tests written:** None
- **API file:** No change (no route uses `requireRole` yet; `docs/api/openapi.json` matches all routes)

**Manual test steps**

1. Setup: run `npm run seed` and note the RA and PM passwords. Temporarily add a test route in `src/routes/auth.route.ts`: `authRouter.get('/role-test', requireAuth, requireRole('RA'), (_req, res) => { res.json({ ok: true }); });` and start `npm run dev`.
2. Sign in as `ra@rolodesk.local` (`POST /auth/login`), then `GET /role-test` with `Authorization: Bearer <RA token>`. Expect 200 `{ "ok": true }`.
3. Sign in as `pm@rolodesk.local`, then `GET /role-test` with the PM token and header `X-Request-Id: qa-1`. Expect 403 with `{ "error": { "code": "Forbidden", "message": "Not allowed", "requestId": "qa-1" } }`.
4. `GET /role-test` with no `Authorization` header. Expect 401 `Unauthorized` (not 403), because `requireAuth` runs first.
5. Run `npm run seed` again and check it still prints `Roles: RA, PM, CO, Admin`.
6. Remove the test route.
