# TASK-007: Seeder for roles and one account per role

- **Status:** To do
- **Depends on:** TASK-006
- **Sources:** [PRD 01](../prd/01-login-roles-access.md#roles), [database.md](../engineering/database.md#login-and-access-prd-01-t009), [T009](../engineering/tdr/T009-jwt-access-token.md), [architecture.md](../engineering/architecture.md#config)

## What

`npm run seed` creates the four roles and one local account per role, gives each account a new random password, and prints the emails and passwords at the end.

## Why

Roles are fixed in version 1 and loaded by a seeder (database.md). There is no sign-up and no user screen yet (PRD 01), so developers need accounts to sign in with.

## How

- **Config:** add `NODE_ENV` (`development` | `test` | `production`) to `src/config/` and `.env.example`. Set it in `tests/setup.ts` too.
- **Password helper:** `src/lib/password.ts` with `hash` and `verify`, using the `bcrypt` package at cost 12 (T009). Sign-in (TASK-008) uses the same helper.
- **Repositories:** `roles.repository.ts` (upsert by name) and `users.repository.ts` (upsert a user by email, setting name, role and password hash).
- **Seeder:** `prisma/seed.ts`, run with tsx.
  - It exits with an error and changes nothing when `NODE_ENV` is `production`.
  - Upserts the roles `RA`, `PM`, `CO`, `Admin`.
  - Upserts one user per role: `ra@rolodesk.local`, `pm@rolodesk.local`, `co@rolodesk.local`, `admin@rolodesk.local`, with names like `Seed RA`. Time zone uses the default.
  - Each run makes a new random password per account, saves its bcrypt hash, and so resets the password of an existing seeded account.
  - At the end it prints a table of role, email and password.
  - It goes through the repositories and the password helper, not raw SQL.
- **Scripts:** `npm run seed` (tsx with `--env-file=.env`), and the `prisma.seed` entry in `package.json`, so `npx prisma migrate reset` seeds too.
- **README:** add `npm run seed` to the Setup steps, after the migrations.

**Done when:**

- `npm run seed` on a migrated database creates 4 roles and 4 users, and prints 4 emails with passwords.
- Running it again creates no duplicates and prints new passwords. The old passwords no longer match the stored hashes.
- With `NODE_ENV=production`, it exits with an error and the database is unchanged.
- Passwords are stored only as bcrypt hashes.

## Decisions

- Random password per account on every run, printed at the end.
- Emails `ra@`, `pm@`, `co@`, `admin@rolodesk.local`.
- `NODE_ENV` added to config; the seeder refuses to run in production.
- `prisma/seed.ts`, run with `npm run seed`, using repositories and the password helper.
- The `bcrypt` package (native) at cost 12.
- `role_permissions` rows are not seeded yet; they come with the permissions work.

## Open questions

- None
