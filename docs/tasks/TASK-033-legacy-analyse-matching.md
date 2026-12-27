# TASK-033: Analyse staged rows: companies, duplicates and project links

- **Status:** To do
- **Depends on:** TASK-032
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [PRD 03](../prd/03-experts-clients-projects.md), [T010](../engineering/tdr/T010-import-staging-table.md), [database.md](../engineering/database.md)

## What

`legacy:analyse` also matches each row against other rows and existing records: company names, likely duplicate experts, and each project's client, main contact and owning PM. Each match is written as an issue with a suggestion. This adds the `company_aliases` table.

## Why

Matching is the hardest part of the import. A missed company match breaks the restricted company check (database.md), and a wrong merge joins two people's data. Every match must be written down, and guesses must wait for a yes (PRD 06).

## How

- **Migration:** `company_aliases` (`id`, `company_id` → `companies`, `name`, `created_at`, `updated_at`) with a unique index on `lower(name)`, plus a `pg_trgm` GIN index on `companies.name` and `company_aliases.name` for close spellings (declared with `@@index(..., map:)`). The import reads and writes aliases through its own repository in `scripts/legacy/import/repositories/`.
- **Rules** in `scripts/legacy/import/rules/`, called from `analyse.service.ts`. Existing companies, aliases and users are read through the import's own repositories. Analyse writes nothing outside `import_rows`.
- **Company names** (employment text and project restrictions). The match runs against existing companies and aliases, and against the other names found in this run:
  - exact name or alias, in any case: certain
  - the same name without a legal ending (Inc, Inc., AG, SE, Ltd, PLC, LLC, S.A., N.V.): certain
  - a close spelling (`pg_trgm` similarity over a set value kept as a constant): a guess, `company_spelling`
  - no match: suggests a new company (certain)
- **Duplicate experts.** A row is compared with the earlier rows (lower old CRM ID) that aren't `failed`:
  - same email in any case: `duplicate_email`
  - same phone, compared as digits only: `duplicate_phone`
  - similar name: the same after removing accents and case, first and last name swapped, an initial or short form of the first name, or one letter off: `duplicate_name`
  - each is a guess, "merge into row X", on the later row only. A row that matches several kinds gets one issue per kind, all pointing at the same row.
- **Project links:**
  - Client: the `client_id` must be a staged client row that isn't `failed`. If not, `missing_client`, with no fix.
  - Main contact: the name must match one of that client's contacts after whitespace and accent rules (certain). A close spelling is a guess, `contact_spelling`. No match has no fix.
  - Owning PM by `owner_email`:
    - same email in any case as a PM user: certain
    - the email belongs to a user who isn't a PM: no fix
    - one letter off, or the same name on another domain, compared with users and with the other owner emails in the file: a guess, `owner_email_close`, "use this email"
    - no match: suggests a new PM user with the owner's name and email (certain)
- Each guess's issue type is the name `legacy:fix --accept` uses (TASK-034).
- **Done when:**
  - Unit tests in `tests/legacy/import/` cover each match rule, including names that look alike but aren't (two people with the same name and different email and phone get only `duplicate_name`).
  - On the default generated files: every planted duplicate's later row has a duplicate issue pointing at the right row, every `missing_client` project has an issue, and every `owner_email_typo` and `owner_email_domain` variant gets `owner_email_close` with the real email.
  - Every `company_misspelling` defect gets a `company_spelling` guess, and every `company_legal` one a certain match to the right company.
  - Analyse writes nothing to `companies`, `company_aliases` or `users`.

## Decisions

- Companies are matched through `company_aliases` plus rules, with no committed alias list. Abbreviations and old names become new companies unless a reviewer fixes them (PRD 06).
- A close spelling is only a suggestion.
- Duplicates are never merged on their own: each kind is a guess for fix to accept.
- PMs are matched by email. A close email waits for a yes. With no match, a new PM is suggested.

## Open questions

- None
