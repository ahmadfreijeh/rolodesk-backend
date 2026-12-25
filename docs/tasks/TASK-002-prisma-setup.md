# TASK-002: Prisma connection to Postgres

- **Status:** To do
- **Depends on:** TASK-001
- **Sources:** [T003](../engineering/tdr/T003-core-stack.md), [T001](../engineering/tdr/T001-layered-architecture.md), [database.md](../engineering/database.md)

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

## Groomed

- 2026-12-25: Docker removed to save time. Postgres and Redis run locally instead; the README lists them as prerequisites. Task renamed from "Local Docker and Prisma".
