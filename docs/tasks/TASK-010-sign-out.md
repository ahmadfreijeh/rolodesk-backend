# TASK-010: Sign-out

- **Status:** To do
- **Depends on:** TASK-009
- **Sources:** [T009](../engineering/tdr/T009-jwt-access-token.md), [architecture.md](../engineering/architecture.md#auth)

## What

`POST /auth/logout` raises the user's `token_version`, so every token they hold stops working.

## Why

Sign-out must end access right away (T009). A JWT can't be deleted, so the server rejects old tokens by their version instead.

## How

- **Route:** `POST /auth/logout` with the auth middleware from TASK-009.
- **Service:** `auth.service.ts` adds 1 to the current user's `token_version`. This signs the user out on all devices.
- **Repository:** `users.repository.ts`: increment `token_version` by user ID.
- **Controller:** returns 204. The client drops its token.
- Without a valid token, the auth middleware returns 401.

**Done when:**

- After signing in, `POST /auth/logout` returns 204 and the user's `token_version` is 1 higher.
- `GET /auth/me` with the old token then returns 401.
- A second token for the same user (signed in on another device) also returns 401.
- Signing in again gives a new token that works.
- `POST /auth/logout` with no token returns 401.

## Decisions

- Sign-out ends every sign-in of the user, not just the current device (T009).

## Open questions

- None
