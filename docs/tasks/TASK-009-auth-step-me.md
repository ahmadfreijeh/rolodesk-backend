# TASK-009: Auth step and current user

- **Status:** To do
- **Depends on:** TASK-008
- **Sources:** [architecture.md](../engineering/architecture.md#auth), [T009](../engineering/tdr/T009-jwt-access-token.md), [T007](../engineering/tdr/T007-soft-delete.md)

## What

An auth middleware that turns the `Authorization: Bearer` token into the current user and role on the request, and `GET /auth/me` that returns them.

## Why

Every request except the health check and sign-in must come from a signed-in user (architecture.md, Request flow). `GET /auth/me` lets the screen know who is signed in and their role, and makes the auth step checkable.

## How

- **Middleware:** `src/middleware/auth.ts`. It reads the `Authorization` header, takes the token after `Bearer `, and calls the auth service. On success it puts the user and role on the request (typed via Express `Request`).
- **Service:** `auth.service.ts` checks the token with the helper from TASK-008, then loads the user by `sub` with their role in one query. It throws `Unauthorized` (401) when:
  - there is no header, or it isn't `Bearer <token>`,
  - the token's signature is wrong, it has expired, or it isn't HS256,
  - no user has that ID, or the user has `deleted_at` set, or
  - the token's `ver` doesn't match `users.token_version`.
- The user and role are loaded fresh on every request, so a role change takes effect on the next request. The role is never read from the token (T009).
- **Repository:** `users.repository.ts`: find by ID with role (deleted users included, so the service can reject them).
- **Route:** `GET /auth/me` with the auth middleware. Returns 200 with `{ user: { id, email, name, role, timeZone } }`, the same user shape as sign-in.
- No role check yet: that needs `role_permissions` and is a later task.

**Done when:**

- After signing in, `GET /auth/me` with the token returns 200 with the user and role.
- No header, a header without `Bearer`, or a made-up token returns 401.
- An expired token returns 401.
- A token signed with another secret returns 401.
- A user with `deleted_at` set gets 401.
- Changing a user's `role_id` in the database shows the new role on the next `GET /auth/me`, with the same token.
- Raising a user's `token_version` in the database makes their old token return 401.

## Decisions

- Middleware lives in `src/middleware/`.
- The user is loaded from the database on every request; the token only says who it is.
- Auth puts the user and role on the request; the `role_permissions` check comes later.

## Open questions

- None
