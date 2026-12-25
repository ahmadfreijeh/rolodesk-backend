# TASK-011: Role check on routes

- **Status:** To do
- **Depends on:** TASK-009
- **Sources:** [PRD 01](../prd/01-login-roles-access.md), [architecture.md](../engineering/architecture.md), [T001](../engineering/tdr/T001-layered-architecture.md)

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
