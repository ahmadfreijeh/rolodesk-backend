# rolodesk-backend

Backend for Rolodesk, an internal CRM for an expert network. It helps the team find experts for client projects and book paid calls between them.

- **Experts:** profiles, where they work, and compliance (terms signed and a conflict check, checked every day).
- **Clients and projects:** client accounts, contacts, and the projects they ask for, each with a call budget.
- **Pipeline:** each project's experts move from Sourced to Completed. The rules block experts who aren't compliant or who work at a restricted company.
- **Calls and billing:** book, complete or void a call; expert fees and client credits are worked out from billable time.
- **Roles:** Research Associate, Project Manager, Compliance Officer and Admin, each with its own access.

**Stack:** Node 22, TypeScript, Express 5, Postgres with Prisma, Zod, BullMQ with Redis, Pino, Vitest. See [docs/](docs/README.md) for the requirements, architecture and decisions, and [openapi.json](docs/api/openapi.json) for the API. The frontend is in [rolodesk-fe](https://github.com/ahmadfreijeh/rolodesk-fe).

## Setup

You need Node 22, Postgres 16+ and Redis 7+ running locally.

**One command:** with Postgres and Redis running, this copies `.env.example` to `.env` if there is none, applies the migrations, seeds, imports the committed old CRM data from `legacy-data/`, then starts the API and the worker:

```bash
npm install
npm run local
```

**Step by step:**

```bash
npm install
cp .env.example .env        # then fill in your local values
npx prisma migrate dev
npm run seed                # see Seeding below
npm run dev                 # API on the PORT in .env (3000 in .env.example)
npm run worker              # in a second terminal: the daily compliance job at 06:00 UTC
```

Only the worker needs Redis.

## Seeding

```bash
npm run seed                # all seeders, in order: roles, then users
npm run seed -- roles       # 1. the four roles (run first)
npm run seed -- users       # 2. one account per role, needs the roles
```

- **Order:** roles first, because each user gets a role. Naming several seeders still runs them in this order.
- **Accounts:** one per role, with fixed local passwords (printed at the end too):

| Role | Email | Password |
|---|---|---|
| Research Associate | `ra@rolodesk.local` | `rolodesk-ra` |
| Project Manager | `pm@rolodesk.local` | `rolodesk-pm` |
| Compliance Officer | `co@rolodesk.local` | `rolodesk-co` |
| Admin | `admin@rolodesk.local` | `rolodesk-admin` |

- **Safe to rerun:** seeders upsert, so nothing is duplicated.
- **Not in production:** it refuses to run when `NODE_ENV` is `production`.
- **No other data:** companies, experts, clients and projects come from the old CRM import (see [Import the old CRM data](#import-the-old-crm-data)).

## Try the API

```bash
curl http://localhost:3000/health
curl -X POST http://localhost:3000/auth/login -H "Content-Type: application/json" \
  -d '{"email":"ra@rolodesk.local","password":"rolodesk-ra"}'
curl http://localhost:3000/auth/me -H "Authorization: Bearer <token>"
```

Sign-in returns `{ token, user }`. Send the token as `Authorization: Bearer <token>` on every other call. Every endpoint is in [openapi.json](docs/api/openapi.json).

## Commands

```bash
npm run lint                # eslint + prettier --check
npm run format              # prettier --write
npm run typecheck           # src/ and scripts/ (prisma/ is not checked)
npm test                    # all tests
npx vitest run <file>       # one test file; add -t "<name>" for matching tests
npm run build               # compile to dist/
npx prisma migrate dev      # apply or create migrations
```

Tests need no database or `.env`: `tests/setup.ts` sets the config, and service tests mock repositories. The same checks run in CI (see [GitHub and CI](#ai-workflow)).

## AI workflow

This project is built with [Claude Code](https://claude.com/claude-code). Open Claude Code in the repo root; it reads [CLAUDE.md](CLAUDE.md) on start, which points it to the docs and the code rules.

**Setup**

- `.claude/settings.json` blocks Claude from reading or editing `.env`, so the database login and secrets stay with you.
- The GitHub steps use the [GitHub CLI](https://cli.github.com): run `gh auth login` once.

**Skills** (`.claude/skills/`). Only you can start them: type the name in Claude Code, for example `/implement-task TASK-021`.

| Skill | What it does |
|---|---|
| `/task-plan` | Breaks a feature or PRD into small tasks in `docs/tasks/`, asks every open question first, and updates any doc whose decision changes |
| `/groom-task` | Checks an old task against the current code and docs, asks about each drift, then rewrites the task |
| `/implement-task` | Builds one task through the layers, runs lint, typecheck and tests, then marks it QA with manual test steps |
| `/task-tests` | Writes and runs tests for one task; run by the `task-tester` agent when `/implement-task` asks and you agree |
| `/review-branch` | Reviews every changed line on the branch against the architecture and code rules, and fixes only what you approve |
| `/finalize` | Runs the checks, pushes, opens the PR with `gh` and waits for CI to pass. It never merges |
| `/ai-log` | Updates [AI_LOG.md](AI_LOG.md), the honest summary of how the project was built with AI |

**Usual flow:** `/task-plan` → `/implement-task` (with tests) → `/review-branch` → `/finalize` → you review and merge.

**GitHub and CI.** [ci.yml](.github/workflows/ci.yml) runs on every pull request and every push to `main`: `npm ci`, then lint, typecheck, test and build on Node 22. `/finalize` waits for it and, if a check fails, shows the failing log and asks before fixing. You merge every PR yourself, and commits and PRs carry no Claude attribution.

## Finding an API error

Every 4xx and 5xx is saved to `logs/errors/YYYY-MM-DD.log` (one file per UTC day, one JSON line per error, with the request, user ID and stack; passwords hidden). Search it with the `requestId` from the response:

```bash
grep "<requestId>" logs/errors/*.log
```

The folder is ignored by git, and old files aren't deleted automatically.

## Fake old CRM data

`npm run legacy:generate` writes a messy export of the old CRM, for building and testing the import. It needs no database or `.env`.

| Option | Default | |
|---|---|---|
| `--seed` | 42 | The same seed and sizes always give the same files |
| `--experts` | 5000 | Real people; duplicate rows come on top (about 8%) |
| `--clients` | 200 | One row each, no duplicates |
| `--projects` | 500 | |
| `--out` | `legacy-data/` | Committed with the default seed and sizes; files with the same names are overwritten |

Example: `npm run legacy:generate -- --seed 7 --experts 50 --clients 5 --projects 10 --out /tmp/legacy`

It writes `experts.csv`, `clients.csv`, `projects.csv` and `ground-truth.json`, which lists the rows that are really the same person and every planted defect.

## Import the old CRM data

The import runs as commands, in this order (PRD 06, [T010](docs/engineering/tdr/T010-import-staging-table.md)). They need the database and `.env`, and `npm run seed` first (import needs the PM role). Each command handles clients, then experts, then projects, and can be run again: it picks up rows by status where the last run stopped.

```bash
npm run legacy:stage                                   # read the CSV files into import_rows
npm run legacy:analyse                                 # check each row and write its issues
npm run legacy:fix -- --accept duplicate_email         # apply fixes, merge accepted duplicates
npm run legacy:import                                  # save clean and approved rows into the real tables
npm run legacy:score -- --truth legacy-data/ground-truth.json   # compare with the ground truth, also saved as legacy-data/score.csv
```

| Command | Options |
|---|---|
| `legacy:stage` | `--dir` (default `legacy-data/`), `--entity` |
| `legacy:analyse` | `--entity`, `--dry-run` |
| `legacy:fix` | `--entity`, `--dry-run`, `--accept` and `--reject`: comma-separated guess types for every row, or `<old CRM ID>:<type>` for one row |
| `legacy:import` | `--entity`, `--status clean\|approved` (both if not given), `--dry-run` |
| `legacy:score` | `--truth` (default `legacy-data/ground-truth.json`), `--out` (default `score.csv` beside the truth file) |

**All at once** (on the default generated files):

```bash
npm run legacy:all     # generate, stage, analyse, fix (accepting duplicate_email,duplicate_phone), import, score
npm run legacy:fresh   # local dev only: wipes the database (prisma migrate reset), seeds, then runs legacy:all
```

Each step runs only if the one before it worked. `legacy:fresh` deletes all data, so never run it against production.

**The import report:** `legacy:score` prints the score against the ground truth and saves it as `legacy-data/score.csv` (committed with the default data). What happened to each row (merged, fixed or rejected, with its issues and the fixes applied) is kept on its row in the `import_rows` table: `status`, `issues`, `cleaned` and `merged_into_id`.

`--entity` is `client`, `expert` or `project`. `--dry-run` prints what would happen and saves nothing. Only `legacy:import` writes to the real tables. To start over, empty the staging table: `TRUNCATE import_rows;`.
