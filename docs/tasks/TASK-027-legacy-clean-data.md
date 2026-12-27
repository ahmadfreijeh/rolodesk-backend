# TASK-027: Generate clean legacy CSV files from a seed

- **Status:** QA
- **Depends on:** TASK-001
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md), [T008](../engineering/tdr/T008-runtime-tooling.md)

## What

A command, `npm run legacy:generate`, that writes a fake export of the old CRM: three clean CSV files and `ground-truth.json`. The same seed always gives the same files.

## Why

The import from the old CRM needs data to be built and tested against (PRD 03), and there is no real export to use. Clean data comes first, so TASK-028 and TASK-029 can add mess on purpose and know exactly what they changed.

## How

- **Files:** the code lives in `scripts/legacy/generator/`, with the entry point `scripts/legacy/generator/generate.ts`. Types go in `src/types/legacy.types.ts`. It is a standalone script: no database, no Prisma, no `.env`.
- **Command:** `"legacy:generate": "tsx scripts/legacy/generator/generate.ts"` in `package.json`.
- **Options:**

  | Option | Default |
  |---|---|
  | `--seed` | 42 |
  | `--experts` | 5000 |
  | `--clients` | 200 |
  | `--projects` | 500 |
  | `--out` | `legacy-data/` |

  A bad value (not a whole number, or an unknown option) stops the script with a clear message. Sizes count real records, before any duplicates are added.
- **Tooling:** lint and typecheck also cover `scripts/`. `npm run build` still builds only `src/`. Add `legacy-data/` to `.gitignore` and `.prettierignore`.
- **Same seed, same files:**
  - Add `@faker-js/faker` as a dev dependency, pinned to an exact version (no `^`).
  - All randomness comes from the seed. No `Math.random()`, no `Date.now()`, no "today".
  - Dates count back from a fixed day kept in a constant.
  - No run time or absolute path is written to any file.
- **People:** fictional names from faker, in several locales so some have accents. Emails use `example` domains only. Phone numbers are made up.
- **Currencies:** each expert is paid in the currency of their country. There are 20, including JPY (no decimals) and KWD (three), and rates are written with that currency's decimals.
- **Companies:** a committed list of real company names in `scripts/legacy/generator/`. Each has its legal name, and where they exist its brand, abbreviation and old name. The clean files always use one main name per company.
- **CSV files:** UTF-8, with a header row and correct quoting. Every row has an old CRM ID that is unique in its file.

  | File | Holds |
  |---|---|
  | `experts.csv` | name, email, phone, country, bio, rate, currency, sectors, employment history (free text in one column), terms date, conflict check, created at |
  | `clients.csv` | name, type, and the contacts as columns (name, email, phone), created at |
  | `projects.csv` | client ID, main contact, owner, owner email (since TASK-030), brief, restricted companies, call budget, status, created at |

- **Created at:** a UTC time such as `2019-03-04T14:30:00Z`. It goes up with the ID.
- **Clean means consistent:** every ID points at a real row, a project's main contact is one of its client's contacts, and end dates aren't before start dates.
- **`ground-truth.json`:** the seed and sizes used, the list of people with the expert row IDs that belong to each (one each for now), the clients in the same shape, and an empty `defects` list.
- **Done when:**
  - `npm run legacy:generate` writes the four files, with 5,000 experts, 200 clients and 500 projects.
  - Two runs with the same seed give files that are identical byte for byte. A different seed gives different files.
  - Smaller sizes work, for example `npm run legacy:generate -- --experts 50 --clients 5 --projects 10`.
  - `npm run lint` and `npm run typecheck` pass and cover `scripts/`.

## Decisions

- Script only: no PRD and no importer.
- No call history for now: calls were built first, then taken out. There is no `calls.csv` and no `--calls` option. Projects keep their call budget.
- Three CSV files. There is no companies file and no contacts file: contacts are columns on the client row, and company names appear only in employment text, project restrictions and client names.
- 5,000 experts means real people. Duplicate rows come on top.
- The code lives in `scripts/legacy/generator/`, not in `src/` or `prisma/`.
- Names come from `@faker-js/faker`, pinned. Upgrading it can change the files for the same seed.
- The output is not committed. Anyone can make it again from the seed.
- Employment history is one free-text column even in the clean data, because that is how the old CRM stored it. The clean version uses one consistent format.
- Rates come in many currencies, not only dollars.

## Open questions

- None

## QA

- **Built:**
  - `scripts/legacy/generator/generate.ts` (entry point), with the rest in `constants/` (lists and settings), `helpers/` (small functions) and `services/` (the build steps)
  - `src/types/legacy.types.ts`
  - `tsconfig.scripts.json`, `package.json` and `package-lock.json` (`legacy:generate`, `typecheck` also covers `scripts/`, `@faker-js/faker` pinned to 10.6.0), `eslint.config.js`
  - `.gitignore`, `.prettierignore`, `CLAUDE.md`
- **Checks:** lint pass, typecheck pass, tests pass (existing 228)
- **Tests written:** None (skipped)
- **API file:** No change (no routes added or changed)
- **Notes:**
  - All dates count back from a fixed export day, 2026-01-01, except terms dates: they count back up to 540 days from 2026-12-15, so most compliance is still in date when the import is tested.
  - About a third of the clients are real companies from the list. The rest are made-up consulting firms and funds.
  - Two people can share a name, but never an email or phone number. They are listed as different people in the ground truth.
  - About 10% of experts have no compliance recorded, so both fields are blank. That is valid data, not a defect.
  - Since TASK-028, the command also plants duplicate experts. Step 2 below now prints 5400 experts (5,000 real ones), and `defects` is no longer empty.
  - Already checked locally: every Done when item, that references, unique IDs and employment dates are consistent, and that `tsc` builds nothing from `scripts/`.

**Manual test steps**

1. Setup: `npm install`. No database or `.env` is needed.
2. Run `npm run legacy:generate`. It writes `experts.csv`, `clients.csv`, `projects.csv` and `ground-truth.json` to `legacy-data/`, and prints 5000 experts, 200 clients and 500 projects. `git status` doesn't list `legacy-data/`.
3. Run `npm run legacy:generate -- --out /tmp/legacy-b`, then `diff -r legacy-data /tmp/legacy-b`: no differences.
4. Run `npm run legacy:generate -- --seed 7 --out /tmp/legacy-c`, then `diff -rq legacy-data /tmp/legacy-c`: all four files differ.
5. Run `npm run legacy:generate -- --experts 50 --clients 5 --projects 10 --out /tmp/legacy-small`: it prints 54 experts (50 plus 4 duplicates), 5 clients and 10 projects.
6. Open the CSV files in a spreadsheet as UTF-8: accented names look right, and the columns line up.
7. Pick a row in `projects.csv`: its `client_id` is in `clients.csv`, and its main contact is one of that client's contacts.
8. Try bad options: `-- --experts abc`, `-- --bogus 1` and `-- --clients 0`. Each prints a clear message, exits with 1 and writes nothing.
9. Run `npm run lint` and `npm run typecheck`: both pass. Add `const x: number = 'a';` to a file in `scripts/legacy/generator/` and typecheck fails. Undo it.
