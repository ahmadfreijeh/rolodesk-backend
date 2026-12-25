# TASK-007: Seeder for roles and one account per role

- **Status:** Done
- **Depends on:** TASK-006
- **Sources:** [PRD 01](../../prd/01-login-roles-access.md#roles), [database.md](../../engineering/database.md#login-and-access-prd-01-t009), [T009](../../engineering/tdr/T009-jwt-access-token.md), [architecture.md](../../engineering/architecture.md#config)

## What

`npm run seed` creates the four roles and one local account per role, gives each account a new random password, and prints the emails and passwords at the end.

## Why

Roles are fixed in version 1 and loaded by a seeder (database.md). There is no sign-up and no user screen yet (PRD 01), so developers need accounts to sign in with.

## How

- **Config:** add `NODE_ENV` (`development` | `test` | `production`) to `src/config/` and `.env.example`. Set it in `tests/setup.ts` too.
- **Password helper:** `src/lib/password.ts` with `hash` and `verify`, using the `bcrypt` package at cost 12 (T009). Sign-in (TASK-008) uses the same helper.
- **Repositories:** `roles.repository.ts` (upsert by name, find by name) and `users.repository.ts` (upsert a user by email, setting name, role and password hash).
- **Seeders:** one file per seeder in `prisma/seeders/`, and `prisma/seed.ts` as a runner, run with tsx.
  - The runner takes seeder names from the command: `npm run seed` runs all, `npm run seed -- roles` or `npm run seed -- roles users` runs only those. Named seeders still run in their fixed order (roles, then users). An unknown name exits with an error that lists the names.
  - The runner exits with an error and changes nothing when `NODE_ENV` is `production`.
  - `roles` (`roles.seeder.ts`): upserts the roles `RA`, `PM`, `CO`, `Admin`.
  - `users` (`users.seeder.ts`): upserts one user per role, looking up each role by name (it fails with a clear message if the roles seeder hasn't run): `ra@rolodesk.local`, `pm@rolodesk.local`, `co@rolodesk.local`, `admin@rolodesk.local`, with names like `Seed RA`. Time zone uses the default.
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
- Seeders split by name (`roles`, `users`) in `prisma/seeders/`, run with `npm run seed [-- names]`; no name runs all, in order. They use repositories and the password helper.
- The `bcrypt` package (native) at cost 12.
- `role_permissions` rows are not seeded yet; they come with the permissions work.

## Open questions

- None

## QA

- **Built:**
  - `src/config/index.ts` (`NODE_ENV`), `.env.example`, `tests/setup.ts`
  - `src/lib/password.ts` (`hash`, `verify`, bcrypt cost 12)
  - `src/repositories/roles.repository.ts` (`upsertRoleByName`, `findRoleByName`)
  - `src/repositories/users.repository.ts` (`upsertUserByEmail`)
  - `prisma/seed.ts` (runner: picks seeders by name)
  - `src/types/` (`db.types.ts`, `users.types.ts`, `seed.types.ts`, plus `errors.types.ts` and `config.types.ts` moved out of `src/errors/` and `src/config/`), per the types rule in architecture.md
  - `prisma/seeders/roles.seeder.ts`, `prisma/seeders/users.seeder.ts`
  - `package.json`, `package-lock.json` (`bcrypt`, `@types/bcrypt`, `seed` script, `prisma.seed`)
  - `README.md` (Setup step for `npm run seed`)
- **Checks:** lint pass, typecheck pass, tests pass (12, no new ones)
- **Tests written:** None
- **API file:** No change (no endpoints in this task)

**Notes**

- `NODE_ENV` is now required, so the app and the seeder won't start until `NODE_ENV=development` is added to your `.env`.
- `npm run typecheck` and ESLint only cover `src/` and `tests/`, so `prisma/seed.ts` and `prisma/seeders/` are not in them. It was type-checked on its own and passes.
- `users.repository.ts` can't use Prisma's `upsert` on email, because the email rule is a partial index Prisma doesn't know about. It finds the active user by email (ignoring case), then updates or creates.
- npm held back `bcrypt`'s install script, but its prebuilt binary loads and works.

**Manual test steps**

1. Setup: TASK-006 migrated (`npx prisma migrate dev`) and `NODE_ENV=development` in `.env`.
2. `npm run seed`. Expect a table with 4 rows: roles RA, PM, CO, Admin, emails `ra@`, `pm@`, `co@`, `admin@rolodesk.local`, and a password each.
3. In psql: `SELECT count(*) FROM roles;` and `SELECT email, password_hash FROM users;`. Expect 4 roles and 4 users, each hash starting with `$2b$12$` and no plain passwords anywhere.
4. Run `npm run seed` again. Expect still 4 roles and 4 users (no duplicates) and new passwords printed.
5. Check that an old password no longer matches: `node -e "require('bcrypt').compare('<old RA password>', '<RA password_hash>').then(console.log)"`. Expect `false`; with the new password, expect `true`.
6. `npm run seed -- roles`. Expect only "Roles: RA, PM, CO, Admin" and no passwords printed. `npm run seed -- users`. Expect only the accounts table. `npm run seed -- nope`. Expect "Unknown seeder: nope. Choose from: roles, users." and exit code 1.
7. `npx prisma migrate reset --force --skip-seed`, then `npm run seed -- users`. Expect "Role RA is missing. Run the roles seeder first." Then `npm run seed` seeds both.
8. `NODE_ENV=production npm run seed`. Expect "Refusing to seed: NODE_ENV is production.", exit code 1 (`echo $?`), and the users' `updated_at` unchanged.
9. `npx prisma migrate reset --force`. Expect it to run the seeder at the end and print the 4 accounts.
10. Remove `NODE_ENV` from `.env` and run `npm run dev`. Expect "Invalid config" naming `NODE_ENV`. Put it back.
11. Open `README.md`. Expect `npm run seed` in Setup, after the migrations.
