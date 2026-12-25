# TASK-002: Prisma connection to Postgres

- **Status:** Done
- **Depends on:** TASK-001
- **Sources:** [T003](../../engineering/tdr/T003-core-stack.md), [T001](../../engineering/tdr/T001-layered-architecture.md), [database.md](../../engineering/database.md)

## What

Prisma connected to a locally installed Postgres, with migrations working and an empty schema, plus setup steps in the README. Tables come in later tasks.

## Why

Every repository needs the Prisma client. Getting migrations working now means the schema tasks only add models. The README tells everyone what to have running locally.

## How

**Local Postgres and Redis**

- No Docker. Each developer runs Postgres 16+ and Redis 7+ on their own machine.
- `.env.example` (TASK-001) points `DATABASE_URL` and `REDIS_URL` at local defaults (`localhost`).
- One local database user for now. The separate app user with limited grants (T007) comes with the schema tasks.
- Add a **Setup** section to the root `README.md`:
  - **Prerequisites:** Node 22, Postgres 16+ and Redis 7+ running locally.
  - **Steps:** `npm install`, copy `.env.example` to `.env` and fill in your local values, run the migrations, `npm run dev`.
  - Later tasks add their own commands (such as `npm run worker`).

**Prisma connection**

- Install `prisma` (dev) and `@prisma/client`.
- `prisma/schema.prisma`: the Postgres datasource using `DATABASE_URL`, and the client generator. No models.
- `src/repositories/prisma.ts`: one shared Prisma client. Only files in `src/repositories/` import it (T001).
- Run `prisma generate` after install (`postinstall`), so a fresh clone and CI type check.
- The migrate command (`npx prisma migrate dev`) goes in the README steps.

**Done when:**

- `npx prisma migrate dev` runs against the local Postgres in `.env`, and `npm run typecheck` passes with the client imported in `src/repositories/prisma.ts`.
- The README Setup section lists the prerequisites and the steps above.

## Decisions

- No Docker: Postgres 16+ and Redis 7+ run locally. The README lists them as prerequisites, with no install commands.
- README setup steps are added in this task.
- Restricted database grants wait for the schema tasks; one local database user for now.
- Prisma client in `src/repositories/prisma.ts`.
- `prisma generate` runs in `postinstall`.
- Prisma 6 (`prisma@6`, `@prisma/client@6`): it keeps the URL in `schema.prisma` and `@prisma/client`, as this task describes. Prisma 7 and 8 change that setup.

## Groomed

- 2026-12-25: Docker removed to save time. Postgres and Redis run locally instead; the README lists them as prerequisites. Task renamed from "Local Docker and Prisma".

## Open questions

- None

## QA

- **Built:**
  - `package.json`, `package-lock.json` (`prisma@6` dev, `@prisma/client@6`, `postinstall: prisma generate`)
  - `prisma/schema.prisma`
  - `src/repositories/prisma.ts` (replaces `src/repositories/.gitkeep`)
  - `README.md` (Setup section)
  - `.claude/settings.json` (stops Claude from reading or editing `.env`)
- **Checks:** lint pass, typecheck pass, build pass, tests not run (no `test` script yet; it comes in TASK-004). `npx prisma migrate dev` not run: the example login was refused, and the real one is yours to set.
- **Tests written:** None

**Notes**

- The Prisma client takes its URL from `config.DATABASE_URL`, so app code still reads config only from `src/config` (TASK-001). The Prisma CLI reads `DATABASE_URL` from `.env` through `schema.prisma`.
- `npm audit` reports 4 high findings: a ReDoS in `effect`, pulled in by the Prisma 6 CLI (dev only). The only fix offered is Prisma 8.

**Manual test steps**

1. Setup: Postgres 16 running on `localhost:5432` (`/Library/PostgreSQL/16/bin/pg_isready -h localhost`). In `.env`, set `DATABASE_URL` to your local user, password and a `rolodesk` database.
2. `nvm use`, then `rm -rf node_modules && npm install`. Expect `postinstall` to run `prisma generate` and print "Generated Prisma Client".
3. `npx prisma migrate dev`. Expect it to load `.env`, create the `rolodesk` database if missing, and report the schema is in sync (no migration, as there are no models).
4. Put a wrong password in `DATABASE_URL` and run `npx prisma migrate dev`. Expect `P1000: Authentication failed`. Put the right one back.
5. `npm run typecheck`. Expect it to pass with `src/repositories/prisma.ts` importing `PrismaClient`.
6. `grep -rn "@prisma/client\|repositories/prisma" src`. Expect matches only in `src/repositories/`.
7. Open `README.md`. Expect a Setup section with the prerequisites (Node 22, Postgres 16+, Redis 7+) and the steps: `npm install`, copy `.env.example` to `.env`, `npx prisma migrate dev`, `npm run dev`.
8. `npm run lint` and `npm run build`. Expect both to pass.
