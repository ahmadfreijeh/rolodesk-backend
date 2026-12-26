# rolodesk-backend

Backend for the Rolodesk CRM.

## Setup

**Prerequisites:** Node 22, Postgres 16+ and Redis 7+ running locally.

**Steps:**

1. `npm install`
2. Copy `.env.example` to `.env` and fill in your local values.
3. Run the migrations: `npx prisma migrate dev`
4. Seed the roles and one local account per role: `npm run seed`. It prints the emails and passwords. To run only some seeders, name them: `npm run seed -- roles` or `npm run seed -- users`. It adds no other data: companies, sectors, experts, clients and projects will come from the import (not built yet).
5. `npm run dev`
6. In a second terminal, `npm run worker` to run the background jobs (the daily compliance check at 06:00 UTC). It needs Redis; the API doesn't.

## Debugging API errors

Every API error (4xx and 5xx) is saved in `logs/errors/YYYY-MM-DD.log`, one file per UTC day and one JSON object per line, with the request, the user ID and the full stack. Passwords are hidden. To find an error, search for the `requestId` from the response:

```bash
grep "<requestId>" logs/errors/*.log
```

The folder is ignored by git, and old files are not deleted automatically.

## Fake old CRM data

Generates a messy export of the old CRM, for building and testing the import. It needs no database and no `.env`.

```bash
npm run legacy:generate                                                # default sizes
npm run legacy:generate -- --seed 7                                    # different data
npm run legacy:generate -- --experts 50 --clients 5 --projects 10      # small files
npm run legacy:generate -- --out /tmp/legacy                           # another folder
```

| Option | Default | |
|---|---|---|
| `--seed` | 42 | The same seed and sizes always give the same files |
| `--experts` | 5000 | Real people. Duplicate rows come on top (about 8%) |
| `--clients` | 200 | One row each, no duplicates |
| `--projects` | 500 | |
| `--out` | `legacy-data/` | Ignored by git. Existing files with the same names are overwritten |

It writes `experts.csv`, `clients.csv`, `projects.csv` and `ground-truth.json`, which lists the rows that are really the same and every planted defect.

## Docs

See [docs/](docs/README.md) for the product requirements, the architecture, and the technical decision records.
