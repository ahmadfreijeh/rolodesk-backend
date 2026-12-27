# TASK-033: Analyse staged rows: companies, duplicates and project links

- **Status:** QA
- **Depends on:** TASK-032
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [PRD 03](../prd/03-experts-clients-projects.md), [T010](../engineering/tdr/T010-import-staging-table.md), [database.md](../engineering/database.md)

## What

`legacy:analyse` also matches each row against other rows and existing records: company names, likely duplicate experts, and each project's client, main contact and owning PM. Each match that needs a change or a decision is written as an issue with a suggestion. This adds the `company_aliases` table.

## Why

Matching is the hardest part of the import. A missed company match breaks the restricted company check (database.md), and a wrong merge joins two people's data. Every match must be written down, and guesses must wait for a yes (PRD 06).

## How

- **Already built (TASK-032):** `scripts/legacy/import/services/analyse.service.ts` runs `analyseRecord` (`rules/analyse-row.ts`) on one row at a time, for clients, then experts, then projects, and saves `status` and `issues` through `repositories/import-rows.repository.ts`. A row with any issue is `needs_fix`. Matching needs every row of an entity at once, so the service gathers each entity's rows and their values after the value rules, then runs the match rules over them before saving.
- **Migration:** `company_aliases` (`id`, `company_id` → `companies`, `name`, `created_at`, `updated_at`) with a unique index on `lower(name)` and a `pg_trgm` GIN index on `name`, both written by hand and declared with `@@index(..., map:)`. `companies.name` already has its `pg_trgm` index (`companies_name_trgm_idx`, migration `20261225225654_companies_name_trgm`); reuse it.
- **Repositories** in `scripts/legacy/import/repositories/`: read companies, aliases (including close spellings with `pg_trgm` similarity) and users with their role. Analyse writes nothing outside `import_rows`.
- **Rules** in `scripts/legacy/import/rules/`, called from `analyse.service.ts`. They read each row's values after the TASK-032 value rules (whitespace, garbled accents and so on), from `cleaned` if set, otherwise `raw`.
- **Company names** (each role's company in the employment text, and each name in `restricted_companies`). `companies` starts empty (PRD 03), so the match runs against existing companies and aliases, and against the other names found in this run:
  - exact name or alias, in any case: certain
  - the same name without a legal ending: certain. Endings: Inc, Inc., Incorporated, Corp, Corporation, Company, Co., AG, SE, GmbH, Ltd, Limited, PLC (any case), p.l.c., LLC, S.A., N.V., SA/NV, A/S, ASA, B.V., with or without a comma before, and a leading "The".
  - a close spelling (`pg_trgm` similarity over a set value kept as a constant): a guess, `company_spelling`
  - no match: a new company
  - Between two names in this run, the one used most often is the company, and on a tie the one seen first (lowest old CRM ID). For a legal ending, the name without it wins if it is in the run.
  - **An issue only when the name changes:** a different case, an alias, a legal ending or a close spelling. An exact match and a new company are not issues (TASK-035 creates the company).
- **Duplicate experts.** A row is compared with the earlier rows (lower old CRM ID) that aren't `failed`:
  - same email in any case: `duplicate_email`
  - same phone, compared as digits only: `duplicate_phone`
  - similar name: the same after removing accents and case, first and last name swapped, an initial for the first name, or one letter off: `duplicate_name`. No short forms of first names.
  - each is a guess, "merge into row X", on the later row only. The issue's `cleaned` is the earlier row's `import_rows.id`, and its text names that row's old CRM ID. A row that matches several kinds gets one issue per kind, all pointing at the same row.
- **Project links:**
  - Client: the `client_id` must be a staged client row that isn't `failed`. If not, `missing_client`, with no fix.
  - Main contact: the name must match one of that client's contacts, read from the client row after the value rules (certain). A close spelling is a guess, `contact_spelling`. No match has no fix.
  - Owning PM by `owner_email`:
    - same email in any case as a PM user, or as another owner email in the file: certain
    - the email belongs to a user who isn't a PM: no fix
    - one letter off, or the same name on another domain, compared with users and with the other owner emails in the file: a guess, `owner_email_close`, "use this email". Between two owner emails, the one used on more projects is suggested; on a tie, the one seen later is flagged, suggesting the one seen first. Never applied on its own: a person decides whether it is the same PM or a new one.
    - no match: suggests a new PM user with the owner's name and email (certain)
- Each guess's issue type is the name `legacy:fix --accept` and `--reject` use (TASK-034).
- **Done when:**
  - Unit tests in `tests/legacy/import/` cover each match rule, including names that look alike but aren't (two people with the same name and different email and phone get only `duplicate_name`).
  - On the default generated files: every planted duplicate where neither row is `failed` has a duplicate issue on its later row pointing at the right row, every `missing_client` project has an issue, and every `owner_email_typo` and `owner_email_domain` variant gets `owner_email_close` with the real email.
  - Every `company_misspelling` defect gets a `company_spelling` guess, and every `company_legal` one whose legal name reduces to the main name by the ending rules gets a certain match to the right company.
  - A row whose company names all match exactly, or are new, can still be `clean`.
  - Analyse writes nothing to `companies`, `company_aliases` or `users`.

## Decisions

- Companies are matched through `company_aliases` plus rules, with no committed alias list. Abbreviations, old names and legal names that don't reduce to the main name become new companies unless a reviewer fixes them (PRD 06).
- A close spelling is only a suggestion.
- A company match is an issue only when the name changes. Exact matches and new companies keep a row clean.
- Of two names in one run, the most used is the company, then the first seen.
- Duplicates are never merged on their own: each kind is a guess for fix to accept. The issue points at the earlier row by its `import_rows.id`.
- No short forms of first names: those duplicates are found by email or phone.
- PMs are matched by email. A case-only difference is the same email. A close email is only flagged, suggesting the more used one, and waits for a person to say same PM or new PM. With no match, a new PM is suggested.
- A new PM is not an issue, like a new company. `legacy:analyse` prints the list of PM users import would create, so they can be checked before import runs (user decision, 2026-12-27).
- A close main contact is one letter off, after removing accents and case (user decision, 2026-12-27).
- A close company spelling is `pg_trgm` similarity of at least 0.5, or one letter off when the longer name has 4 or more letters. pg_trgm alone missed short names with swapped letters (`Pfiezr`), and one letter off on 2 or 3 letters matched different companies (`BP`, `HP`) (user decision, 2026-12-27).

## Open questions

- None

## Groomed

- 2026-12-27: Legal endings widened (Corporation, Company, GmbH, A/S and more, a leading "The"); Done when covers only legal names that reduce to the main name. PRD 06 updated.
- 2026-12-27: A company match is an issue only when the name changes, so rows with exact or new companies can be clean.
- 2026-12-27: Companies start empty; between two names in a run, the most used wins, then the first seen. PRD 06 updated.
- 2026-12-27: Close owner emails: the one on more projects is suggested, ties flag the later one, never applied on its own; case-only is certain. PRD 06 updated.
- 2026-12-27: Short forms of first names dropped from `duplicate_name`.
- 2026-12-27: Duplicate issue's `cleaned` is the earlier row's `import_rows.id`. TASK-034 updated.
- 2026-12-27: Done when for duplicates covers only pairs where neither row is failed.
- 2026-12-27: `companies.name` trigram index already exists; the migration adds only the alias one.
- 2026-12-27: Main contact is matched against the client row after the value rules. How now says what TASK-032 already built.

## QA

- **Built:**
  - `prisma/schema.prisma` (`CompanyAlias`), `prisma/migrations/20261227115741_company_aliases/migration.sql` (table, `pg_trgm` index, unique `lower(name)`)
  - `scripts/legacy/import/repositories/companies.repository.ts`, `users.repository.ts`
  - `scripts/legacy/import/rules/matching.ts`, `companies.ts`, `duplicates.ts`, `project-links.ts`
  - `scripts/legacy/import/rules/employment.ts` (`readStandardRoles`), `analyse-row.ts` (also returns the values)
  - `scripts/legacy/import/services/analyse.service.ts`, `scripts/legacy/import/commands/analyse.ts` (prints the new PM users)
  - `src/types/legacy-import.types.ts`
  - `docs/prd/06-legacy-import.md`, `docs/tasks/TASK-034-legacy-fix.md` (from grooming)
- **Checks:** lint pass, typecheck pass, tests pass (551), build pass
- **Tests written:** `tests/legacy/import/companies.test.ts`, `duplicates.test.ts`, `project-links.test.ts`; `analyse.service.test.ts` updated (new repositories mocked); `analyse-row.test.ts` (one assertion)
- **API file:** No change (no routes added or changed)
- **Notes:**
  - Issue types: `company_case`, `company_alias`, `company_legal` (certain), `company_spelling` (guess); `duplicate_email`, `duplicate_phone`, `duplicate_name` (guess, `cleaned` = earlier row's `import_rows.id`); `missing_client`, `contact_unknown`, `owner_not_pm` (no fix); `contact_name`, `owner_email_case` (certain); `contact_spelling`, `owner_email_close` (guess); a blank owner email is `required_blank`.
  - Company issues rewrite the whole column text, so they chain like the TASK-032 issues.
  - Analyse now reads every row of each entity it needs, so matching can see earlier rows that are approved or imported. It saves only the rows it picks. With `--entity`, company names are matched only among that entity's rows.
  - Duplicates compare only valid phones: cut-off values like `+420 2` gave false matches. If a row matches different earlier rows in different ways, its issues point at the row it matches in the most ways, then the earliest.
  - An owner email close to both a PM user and another owner email suggests the PM user. A new PM gets the owner's name from the first project that uses the email.
  - Checked on the default files (seed 42): every planted duplicate where neither row failed is found (371; 28 skipped because a row failed), all 26 `missing_client`, all 18 owner typo and domain variants get the real email, all 428 reducible legal names get a certain match, and all 549 misspellings get a guess to the right company (76 to another form of it, such as its legal name). 197 legal names don't reduce, as the task expects. 17 `duplicate_name` guesses are different people with the same or nearly the same name.
  - Seeds 7 and 2024: same results, apart from 2 missed duplicates each: a short first name (`Jon Klein`) with a different email and a damaged phone, or a blank name. Neither can be matched under these rules.
  - A second run gives identical statuses and issues. `companies`, `company_aliases` and `users` are unchanged.

**Manual test steps**

1. Setup: Postgres running, `.env` set, `npx prisma migrate dev` applied. Empty the staging table first (`DELETE FROM import_rows;`), since rows from other files stay keyed by file and line. Run `npm run legacy:generate` (default sizes, seed 42), then `npm run legacy:stage`. Note the counts in `companies`, `company_aliases` and `users`.
2. `\d company_aliases`: columns `id`, `company_id`, `name`, `created_at`, `updated_at`, the indexes `company_aliases_name_trgm_idx` (GIN) and `company_aliases_name_lower_key` (unique on `lower(name)`), and a foreign key to `companies`.
3. `npm run legacy:analyse`: the output lists `company_legal`, `company_spelling`, `duplicate_*`, `missing_client`, `owner_email_case` and `owner_email_close` counts. Under project it also lists "New PM users import would create" with each name and email.
4. Duplicates: in `ground-truth.json`, pick a person with two `rowIds`, such as `100004` and `100051`. The row `100051` has `duplicate_*` issues, `certain: false`, whose `cleaned` is the `id` of row `100004`. Row `100004` has none.
5. Same name, different people: find two experts with the same name but different email and phone. The later one has only `duplicate_name`.
6. Missing client: every `missing_client` defect in `ground-truth.json` has a `missing_client` issue on `client_id`, with `cleaned` null.
7. Owner emails: every `owner_email_typo` and `owner_email_domain` defect has `owner_email_close`, `certain: false`, with `cleaned` equal to the defect's `cleanValue`. An `owner_email_case` defect has a certain `owner_email_case` issue. None of them is applied (`applied: false`).
8. Not a PM: set a project's `cleaned` to its `raw` with `owner_email` changed to the seeded RA's email, then run `npm run legacy:analyse -- --entity project`. That row gets `owner_not_pm` with no fix.
9. Companies: a `company_misspelling` defect row has a `company_spelling` guess on that column, naming the right company. A `company_legal` defect whose legal name reduces (such as `SAP SE` → `SAP`) has a certain `company_legal` issue. A row whose companies are all written the usual way can still be `clean`.
10. Main contact: set a project's `cleaned` with `main_contact` one letter off a contact of its client: it gets `contact_spelling` (guess). With a name that isn't any contact, it gets `contact_unknown` (no fix).
11. Run `npm run legacy:analyse` again: same counts, issues and statuses. The counts in `companies`, `company_aliases` and `users` are the same as in step 1.
12. `npm run legacy:analyse -- --dry-run`: prints the same counts and the new PM list, then "Dry run: nothing was saved."
