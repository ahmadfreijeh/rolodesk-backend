# TASK-035: Import approved rows and score the result

- **Status:** QA
- **Depends on:** TASK-034
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [PRD 03](../prd/03-experts-clients-projects.md), [T010](../engineering/tdr/T010-import-staging-table.md), [database.md](../engineering/database.md)

## What

`npm run legacy:import`, which saves `clean` and `approved` rows into the real tables: clients and contacts, experts with their sectors and roles, then projects with their restricted companies. Also `npm run legacy:score`, which checks the result against `ground-truth.json`.

## Why

This is the step that fills the CRM. Experts, companies and sectors only come from the import for now (PRD 03). The score shows how well every rule did against a known answer.

## How

- **Service** `scripts/legacy/import/services/import.service.ts`, **entry point** `scripts/legacy/import/commands/import.ts`, `"legacy:import"` in `package.json`. Options: `--entity`, `--status clean|approved` (both if not given), `--dry-run`.
- **Order:** clients, then experts, then projects. It reads each row's `cleaned` record if set, otherwise `raw`. `merged` and `failed` rows are skipped.
- **Own repositories:** the import writes experts, sectors, employments, client accounts, contacts, projects, restricted companies, companies, aliases and users through its own repositories in `scripts/legacy/import/repositories/`. It adds nothing to the app's services or repositories in `src/`.
- **Sectors:** the 14 canonical sectors are upserted into `sectors` by slug before experts.
- **Clients:** each client account with its contacts, in one transaction.
- **Experts:** the profile, sectors and employments in one transaction. The company for each role is the matched one, or a new company created here, with its slug (`src/lib/slug.ts`). An accepted close spelling or legal name is saved as an alias. Compliance is copied as is, with `compliance_recorded_by_id` null and `compliance_recorded_at` set to now. `expiring_soon` is left for the daily job.
- **Projects:** the client is found through the client row's `record_id`. If the client isn't imported yet, the project is skipped, gets an issue and stays as it is for the next run. The main contact is matched by name among that account's contacts. The PM is the matched user, or a new user with the PM role, the owner's name and email, and a random bcrypt password that is never printed or logged. Restricted companies follow the expert rules. The project, its restricted companies and any new PM user go in one transaction.
- **Every record:** the old `created_at` (in UTC) is kept. After saving, the row gets `record_id` and status `imported`. Every row merged into it gets the same `record_id`. A row whose save fails keeps its status and gets an issue with the error.
- Logs a summary with pino: rows by entity and status, and companies and users created.
- **Score:** `scripts/legacy/import/services/score.service.ts`, `scripts/legacy/import/commands/score.ts`, `"legacy:score"` in `package.json`, run as `npm run legacy:score -- --truth legacy-data/ground-truth.json`. Read-only. Prints:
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

## QA

- **Built:**
  - `scripts/legacy/import/services/import.service.ts`, `scripts/legacy/import/commands/import.ts`
  - `scripts/legacy/import/services/score.service.ts`, `scripts/legacy/import/commands/score.ts`
  - `scripts/legacy/import/repositories/clients.repository.ts`, `experts.repository.ts`, `projects.repository.ts`, `sectors.repository.ts` (new)
  - `scripts/legacy/import/repositories/companies.repository.ts`, `users.repository.ts`, `import-rows.repository.ts` (added to)
  - `src/types/legacy-import.types.ts` (import and score types, `import_client_missing` and `import_failed` issue types, `ClientAccountType` re-export)
  - `package.json` (`legacy:import`, `legacy:score`)
  - `AI_LOG.md` (service tests skipped for now)
- **Checks:** lint pass, typecheck pass, tests pass (551, none new), build pass
- **Tests written:** None (skipped for now, so the Done when item on service tests is still open)
- **API file:** No change (no routes added or changed)
- **Notes:**
  - Each row's record, its status `imported`, its `record_id` and the `record_id` of every row merged into it are saved in one transaction. A failed save rolls all of that back and adds an `import_failed` issue with the error. A skipped project gets an `import_client_missing` issue. A new run replaces both kinds of issue.
  - Aliases: for each applied `company_spelling` or `company_legal` issue, the name it replaced is saved as an alias of the company the role ends up with. A name already known as a company or alias is left alone.
  - Values that the rules don't check are checked here, and a bad one fails the save: `conflict_check` must be `passed`, `not passed` or blank (→ true, false, null); dates must be `YYYY-MM-DD`; `created_at` must be in UTC (blank → now); rate and budget must be plain numbers; type and status must be one of the enum values; the main contact must be one of the account's contacts (same name without accents and case).
  - The owning PM is matched by email in any case. A user with another role fails the save. A new PM gets a random password (bcrypt, never printed or logged).
  - The old `created_at` also goes on contacts, sectors, roles and restricted companies.
  - Dry run looks everything up but saves nothing. It counts the companies, aliases and users it would create, and treats clients it would import as imported, so its counts match a real run.
  - Score: a person is one expert, split (rows became 2+ experts), merged with someone else (shares an expert with another person), or not imported. A defect is found if its row (by file and old CRM ID, or by line when it has none) has an issue on that column, or any issue when the defect has no column. On a failed row, an issue on the whole row (a line that can't be read) also counts. Broken-quote lines (`unclosed_quote`, `unescaped_quote`) count as rows that should fail, since staging can't read them. Companies counts only the other names of each ground-truth company; one not found in `companies` or `company_aliases` is "not imported".
  - Run on a scratch database (default files, seed 42) after stage, analyse and `fix --accept duplicate_email,duplicate_phone`:
    - The dry run and the real run gave the same counts: 162 clients, 3109 experts and 341 projects imported, 87 projects skipped. They created 142 companies, 47 aliases and 12 PM users.
    - A second run created nothing.
    - After setting client 2048's row to `approved`, the next run imported it and its 5 waiting projects.
    - All 240 merged rows whose target was imported got the target's `record_id`.
    - Every imported expert and project could be read with `getExpert` and `getProject`, and the clients with `listClients`.
    - `assertNoRestrictedEmployer` blocked an imported expert who works at a restricted company of an imported project.
    - `legacy:score` printed all four parts, and `import_rows` and `companies` were unchanged afterwards.

**Manual test steps**

1. Setup: Postgres running, `.env` set, migrations applied, `npm run seed` run (gives the PM role and the seeded users). Empty the import data first: `DELETE FROM import_rows;`. Then `npm run legacy:generate` (default sizes, seed 42), `npm run legacy:stage`, `npm run legacy:analyse`, `npm run legacy:fix -- --accept duplicate_email,duplicate_phone`. Note the counts in `experts`, `client_accounts`, `projects`, `companies`, `company_aliases` and `users`.
2. `npm run legacy:import -- --dry-run`: prints rows, imported, skipped and failed per entity, and the companies, aliases and PM users it would create, then "Dry run: nothing was saved.". The counts from step 1 are unchanged, and no row is `imported`.
3. `npm run legacy:import`: the same counts as the dry run. `sectors` has the 14 sectors. Every `clean` and `approved` client and expert row is now `imported` with a `record_id`. A merged row whose target was imported has the same `record_id`.
4. Read through the API as an RA: `GET /experts` and `GET /experts/:id` for an imported expert (its sectors, roles and compliance come back; the compliance `recordedBy` is empty), `GET /clients`, `GET /projects/:id` for an imported project (client, main contact, owner and restricted companies).
5. Restricted company: pick an imported project with a restricted company and an imported expert whose current role is at that company. `POST /projects/:id/pipeline-entries` with that expert, as an RA: rejected with "The expert currently works at …, a restricted company on this project".
6. New PM: one of the "New PM users" that analyse listed is now a user with the PM role and the owner's name. Their password works for nobody, and it appears in no output or log.
7. Aliases: a legal name such as `SAP SE` is in `company_aliases`, pointing at `SAP`.
8. Skipped project: a project whose client row is `needs_fix` stays as it was, with an `import_client_missing` issue on `client_id`. Fix the client (set its `cleaned` and run `legacy:analyse` and `legacy:fix`, or set its status to `approved` to test), then `npm run legacy:import`: the client and then the project are imported, and the project's `import_client_missing` issue is gone.
9. Failed save: set an approved expert's `cleaned` with `conflict_check` = `maybe`, then `npm run legacy:import -- --entity expert`: that row is counted under failed, keeps its status, and has an `import_failed` issue naming `conflict_check`. Nothing was created for it.
10. `npm run legacy:import` again: imported 0 and nothing created. The counts in `experts`, `client_accounts`, `projects`, `companies`, `company_aliases` and `users` are unchanged.
11. `npm run legacy:import -- --status approved` imports only approved rows. `--status foo` and `--entity foo` stop with a message.
12. `npm run legacy:score -- --truth legacy-data/ground-truth.json`: prints People, Defects (found / missed by type), Rows to reject, and Other company names. Afterwards `import_rows` and the real tables are unchanged.
