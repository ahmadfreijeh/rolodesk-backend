# TASK-035: Import approved rows and score the result

- **Status:** To do
- **Depends on:** TASK-034
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [PRD 03](../prd/03-experts-clients-projects.md), [T010](../engineering/tdr/T010-import-staging-table.md), [T001](../engineering/tdr/T001-layered-architecture.md), [database.md](../engineering/database.md)

## What

`npm run legacy:import`, which saves `clean` and `approved` rows into the real tables: clients and contacts, experts with their sectors and roles, then projects with their restricted companies. Also `npm run legacy:score`, which checks the result against `ground-truth.json`.

## Why

This is the step that fills the CRM. Experts, companies and sectors only come from the import for now (PRD 03). The score shows how well every rule did against a known answer.

## How

- **Service** `src/services/legacy-import.service.ts`, **entry point** `src/cli/legacy-import.ts`, `"legacy:import"` in `package.json`. Options: `--entity`, `--status clean|approved` (both if not given), `--dry-run`.
- **Order:** clients, then experts, then projects. It reads each row's `cleaned` record if set, otherwise `raw`. `merged` and `failed` rows are skipped.
- **Through each module's service** (T001): the import service never calls another module's repository. Add the create functions the services don't have yet (experts with sectors and employments, client accounts with contacts, projects with restricted companies, companies, aliases, sectors, PM users), each taking a transaction.
- **Sectors:** the 14 canonical sectors are upserted into `sectors` by slug before experts.
- **Clients:** each client account with its contacts, in one transaction.
- **Experts:** the profile, sectors and employments in one transaction. The company for each role is the matched one, or a new company created here, with its slug (`src/lib/slug.ts`). An accepted close spelling or legal name is saved as an alias. Compliance is copied as is, with `compliance_recorded_by_id` null and `compliance_recorded_at` set to now. `expiring_soon` is left for the daily job.
- **Projects:** the client is found through the client row's `record_id`. If the client isn't imported yet, the project is skipped, gets an issue and stays as it is for the next run. The main contact is matched by name among that account's contacts. The PM is the matched user, or a new user with the PM role, the owner's name and email, and a random bcrypt password that is never printed or logged. Restricted companies follow the expert rules. The project, its restricted companies and any new PM user go in one transaction.
- **Every record:** the old `created_at` (in UTC) is kept. After saving, the row gets `record_id` and status `imported`. Every row merged into it gets the same `record_id`. A row whose save fails keeps its status and gets an issue with the error.
- Logs a summary with pino: rows by entity and status, and companies and users created.
- **Score:** `src/services/legacy-score.service.ts`, `src/cli/legacy-score.ts`, `"legacy:score"` in `package.json`, run as `npm run legacy:score -- --truth legacy-data/ground-truth.json`. Read-only. Prints:
  - people: how many ground-truth people became exactly one expert, were split across two, or were merged with someone else
  - defects found and missed, by type (an issue on the same row and column)
  - rows to reject that `failed`, and rows that `failed` but shouldn't have
  - company names matched to the right company, matched to the wrong one, and made into a new company
- **Done when:**
  - On the default generated files, after `stage`, `analyse`, `fix --accept duplicate_email,duplicate_phone` and `import`: every imported expert, client and project can be read through the existing API, and the restricted company check works on imported projects.
  - Running `legacy:import` again creates nothing new.
  - A project whose client is `needs_fix` is skipped, and is imported on a later run once the client is.
  - `--dry-run` saves nothing.
  - `legacy:score` prints all four parts, and makes no writes.
  - Service tests cover each entity, the skipped project, a new PM user and a failed save, with the services mocked.

## Decisions

- Only `clean` and `approved` rows are imported. Clean rows need no approval (PRD 06).
- Import is the only step that writes to the real tables, including new companies, aliases and PM users.
- New PM users get a random password nobody sees. An Admin sets one later.
- Imported compliance has no recording CO.
- The score command is part of this task, because it is how the import is checked.

## Open questions

- None
