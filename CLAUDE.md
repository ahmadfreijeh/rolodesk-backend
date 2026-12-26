# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Backend for the Rolodesk CRM: Node 22 (ESM), TypeScript, Express 5, Postgres with Prisma, Zod, Pino, Vitest and Supertest. BullMQ with Redis runs the daily compliance job in its own process (`src/worker.ts`, jobs in `src/jobs/`).

## Commands

```bash
npm run dev                 # tsx watch, loads .env via --env-file
npm run worker              # background jobs (BullMQ), needs Redis
npm run lint                # eslint + prettier --check
npm run format              # prettier --write
npm run typecheck           # tsc --noEmit (covers src/ and scripts/; prisma/ is not checked)
npm test                    # vitest run
npx vitest run tests/services/auth.service.test.ts   # one file
npx vitest run -t "complianceStatus"                 # tests whose name matches
npm run build               # tsc to dist/
npm run legacy:generate     # fake old CRM export to legacy-data/ (3 CSVs + ground-truth.json), no DB or .env needed
npm run legacy:generate -- --seed 7 --experts 50 --clients 5 --projects 10 --out /tmp/legacy   # all options
npx prisma migrate dev      # apply / create migrations
npm run seed                # roles and one account per role; or one: npm run seed -- roles
```

CI (`.github/workflows/ci.yml`) runs lint, typecheck, test and build on every PR. Tests need no database or `.env`: `tests/setup.ts` sets the config values, and service tests mock repositories. The seeder refuses to run when `NODE_ENV=production`, and prints a new random password for each seeded account (`ra@`, `pm@`, `co@`, `admin@rolodesk.local`) on every run.

`legacy:generate` (`scripts/legacy/`) must stay deterministic: the same seed and sizes give identical files. Use only the seeded faker, never `Math.random()`, `Date.now()` or today's date.

## Docs are the source of truth

Read these before changing behaviour. They hold the decisions the code follows:

- `docs/engineering/architecture.md`: layers, request flow, auth, errors, paging, folder layout.
- `docs/engineering/database.md`: the data model and the rules the database enforces.
- `docs/engineering/tdr/`: technical decision records (T001 to T009).
- `docs/prd/`: product requirements.
- `docs/tasks/`: implementation tasks (What / Why / How / Decisions / QA). `docs/tasks/README.md` is the index with statuses (To do → In Progress → QA → Done). Done tasks move to `docs/tasks/done/`.
- `docs/api/openapi.json`: the full HTTP API. Keep it in step with every route and Zod schema you change.

The project skills in `.claude/skills/` drive the workflow: `task-plan`, `groom-task`, `implement-task`, `task-tests` (run by the `task-tester` agent), `review-branch`, `finalize` and `ai-log` (`AI_LOG.md`).

## Architecture

The code is grouped by layer, and each layer calls only the one below it (T001):

```
route → Zod (src/schemas) → controller → service → repository → Prisma
```

- **Routes** attach, in this order, `requireAuth`, then `requireRole(ROLES.X, ...)`, then `validateBody`, `validateQuery` or `validateParams` (`src/middleware/`), then the controller. Use the `ROLES` constant from `src/types/roles.types.ts`, never role strings. `requireRole` is a stand-in until the `role_permissions` table is built.
- **Controllers** only translate HTTP: they read the validated input and `req.user`, call one service function, and send the status and JSON. They never catch errors: Express 5 passes async errors to `src/errors/handler.ts`.
- **Services** hold all business rules, throw the named errors from `src/errors/app-error.ts` (`Unauthorized` 401, `Forbidden` 403, `NotFound` 404, `Conflict` 409, `RuleBroken` 422, `ValidationError` 400), and own transactions via `inTransaction` from `src/repositories/prisma.ts`.
- **Repositories** are the only files that import Prisma, apart from types files, which use its types and re-export its enums, and `src/lib/billing.ts`, which uses its `Decimal`. Every function takes an optional `db: Db = prisma` as its last argument, so a service can pass its transaction client. Prisma errors are turned into plain results here (for example, `createCall` returns `null` on P2002, and the service throws `Conflict`).
- **Modules are isolated:** a service uses another module only through that module's service, never its repository (for example, `projects.service` calls `getExpertRate` in `experts.service`). Small features live under their parent: compliance lives in the `experts.*` files.

### Conventions that span files

- **Types:** every `type` and `interface` lives in `src/types/<domain>.types.ts`. Other files import them with `import type` and declare none of their own. Input types come from the Zod schemas with `z.infer`. A constant a type is built from lives in the same file (`ROLES`, `COMPLIANCE_STATUSES`). If Prisma already has the enum, don't write it again: re-export it from the types file (`ProjectStatus`, `PipelineStage`, `CallStatus`) and import it from there.
- **Comments:** not everything needs a comment. If the code is clear, leave it out. Comment only what the code can't show, such as why it's done that way, in one line.
- **ESM:** relative imports need the `.js` extension.
- **Soft delete (T007):** nothing is hard deleted. Tables that can be deleted have `deleted_at`, and every read filters `deletedAt: null` unless it means to include deleted rows. Unique rules on such tables are partial indexes (`WHERE deleted_at IS NULL`), written by hand in the migration SQL because Prisma's schema can't express them. The same goes for `CHECK`s and `pg_trgm` GIN indexes, which are also declared in `schema.prisma` with `@@index(..., map:)` so Prisma doesn't drop them.
- **Exists checks:** use `findUnique` or `findFirst` with `select: { id: true }`, not `count() > 0`.
- **Lists** are paged with `pagingQuery` (`?page` from 1, `?pageSize` default 20, max 100) and return `{ items, page, pageSize, total }`. Search is a case-insensitive partial match (`contains`, `mode: 'insensitive'`).
- **API shapes:** repositories `select` the view shape, and services map records to `*View` types. Dates are `YYYY-MM-DD` (`src/lib/dates.ts`, UTC). Decimals are returned as numbers. Currencies follow ISO 4217 decimals (`src/lib/currency.ts`).
- **Auth (T009):** a JWT (HS256, 7 days, claims `sub` and `ver`) is sent as `Authorization: Bearer`. The auth step loads the user and role fresh from the database on every request, and rejects deleted users or a `ver` that doesn't match `users.token_version`. The role is never read from the token.
- **Logging (T005):** pino-http logs one line per request, with the request body. Password keys are redacted at any depth by `src/lib/logger.ts`, and the `Authorization` header by a redact path. Every API error is also saved to `logs/errors/YYYY-MM-DD.log` by `src/lib/error-log.ts`. Every error response carries the request ID: `{ error: { code, message, requestId, issues? } }`.
- **Config:** `src/config/index.ts` checks `process.env` with Zod at start-up and exits on bad values. Add every new variable to `.env.example` and to `tests/setup.ts`.
- **Seeders:** `prisma/seed.ts` runs named seeders from `prisma/seeders/` in a fixed order. They call repositories directly and upsert, so running them again is safe. There are only two, `roles` and `users`: all other data comes from the import of the old CRM export (not built yet).
