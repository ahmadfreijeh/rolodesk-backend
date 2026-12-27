# CLAUDE.md

Backend for the Rolodesk CRM. Stack and layers: [architecture.md](docs/engineering/architecture.md).

## Commands

All commands, setup, seeding, the legacy generator options and how to find an API error are in [README.md](README.md). Run `npm run lint`, `npm run typecheck` and `npm test` before you finish a change: CI runs them, plus the build, on every PR.

## Docs are the source of truth

Read the doc before changing what it covers, and update it in the same change.

| Doc | Check it for |
|---|---|
| [architecture.md](docs/engineering/architecture.md) | Layers, request flow, auth, daily job, lists, errors, config, folder layout |
| [database.md](docs/engineering/database.md) | Tables, relationships, soft delete cascades, rules the database enforces, seeders |
| [tdr/](docs/engineering/tdr/README.md) | Decisions T001 to T009 and why |
| [prd/](docs/prd/README.md) | What the product must do |
| [tasks/README.md](docs/tasks/README.md) | Task index and statuses (To do → In Progress → QA → Done); done tasks move to `docs/tasks/done/` |
| [openapi.json](docs/api/openapi.json) | The full HTTP API. Keep it in step with every route and Zod schema you change ([api/README.md](docs/api/README.md)) |

The skills in `.claude/skills/`, the usual flow and how GitHub CI runs: [README.md → AI workflow](README.md#ai-workflow).

## Code rules

Not all of these are spelled out in the docs, so follow them here.

- **Layers** ([T001](docs/engineering/tdr/T001-layered-architecture.md)): route → Zod → controller → service → repository → Prisma. Each layer calls only the one below it.
  - **Routes:** `requireAuth`, then `requireRole(ROLES.X, ...)`, then `validateBody` / `validateQuery` / `validateParams`, then the controller. Use `ROLES` from `src/types/roles.types.ts`, never role strings.
  - **Controllers:** call one service and send the response. They never catch errors.
  - **Services:** throw the named errors from `src/errors/app-error.ts`, and own transactions with `inTransaction` from `src/repositories/prisma.ts`.
  - **Repositories:** the only files that import Prisma (types files and `src/lib/billing.ts` excepted). Every function takes `db: Db = prisma` as its last argument. Turn Prisma errors into plain results here (for example, `null` on P2002, and the service throws `Conflict`).
  - **Modules:** a service uses another module only through that module's service, never its repository. Small features live under their parent (compliance is in the `experts.*` files).
  - **Old CRM import** (`scripts/legacy/import/`, [T010](docs/engineering/tdr/T010-import-staging-table.md)): the one exception. It is used once and then dropped, so it has its own repositories that use Prisma and write straight to the app's tables, without the app's services. Nothing in `src/` imports from it.
- **Types:** every `type` and `interface` lives in `src/types/<domain>.types.ts`; import them with `import type`. Input types come from Zod with `z.infer`. Keep a constant next to the type built from it (`ROLES`, `COMPLIANCE_STATUSES`), and re-export Prisma enums from there in place of writing them again.
- **Imports:** relative imports need the `.js` extension (ESM).
- **Comments:** only for what the code can't show, in one line.
- **Soft delete** ([T007](docs/engineering/tdr/T007-soft-delete.md)): nothing is hard deleted, and every read filters `deletedAt: null` unless it means to include deleted rows. Partial unique indexes, `CHECK`s and `pg_trgm` indexes are written by hand in the migration SQL. Declare the indexes in `schema.prisma` with `@@index(..., map:)` so Prisma doesn't drop them.
- **Exists checks:** `findUnique` or `findFirst` with `select: { id: true }`, not `count() > 0`.
- **Lists:** page with `pagingQuery` ([architecture.md → Lists](docs/engineering/architecture.md#lists)). Search is `contains` with `mode: 'insensitive'`.
- **API shapes:** repositories `select` the view shape, and services map it to `*View` types. Dates are `YYYY-MM-DD` in UTC (`src/lib/dates.ts`). Decimals go out as numbers, rounded to the currency's decimals (`src/lib/currency.ts`).
- **Auth, errors and logging:** follow [architecture.md → Auth](docs/engineering/architecture.md#auth), [→ Errors](docs/engineering/architecture.md#errors) and [T005](docs/engineering/tdr/T005-logging-pino.md). The role is never read from the token, and passwords and the `Authorization` header never reach the logs.
- **Config:** add every new variable to `.env.example` and `tests/setup.ts` ([architecture.md → Config](docs/engineering/architecture.md#config)).
- **Seeders:** only `roles` and `users`; all other data comes from the old CRM import ([database.md](docs/engineering/database.md)).
- **Skipped work:** when I say not now, add it as one short point under [AI_LOG.md → Might have, or later](AI_LOG.md#might-have-or-later).
- **Legacy generator** (`scripts/legacy/generator/`): must stay deterministic, so the same seed and sizes give identical files. Use only the seeded faker, never `Math.random()`, `Date.now()` or today's date.
