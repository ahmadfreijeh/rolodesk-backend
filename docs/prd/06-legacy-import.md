# PRD 06: Import from the Old CRM

## Goal

Bring the clients, contacts, experts and projects from the old CRM's export into the new CRM, without loading bad data, and keep a record of every row: what was wrong with it, what was changed and where it ended up.

## Who uses it

- The team running the move to the new CRM. There is no screen for it in version 1: it is a set of commands.
- Nobody signs in to run it. The commands may run in production, unlike the seeder.

## The export

Three CSV files: `clients.csv` (with up to three contacts as columns), `experts.csv` and `projects.csv`. Every row has an old CRM ID. Projects point at a client by its ID, at the main contact by name, and at the owning PM by name and email. For testing, `npm run legacy:generate` makes a fake export with a `ground-truth.json` that lists every planted defect (TASK-027 to TASK-030).

## How it works

The import runs in four steps, each its own command. Each one only does its own job:

| Step | Command | Does | Writes to |
|---|---|---|---|
| 1 | `legacy:stage` | Reads the CSV files into a staging table, one row per CSV row, with the full record | Staging table only |
| 2 | `legacy:analyse` | Checks each staged row and writes its issues, with a suggested fix where it has one | Staging table only |
| 3 | `legacy:fix` | Applies the suggested fixes into a cleaned copy of the record, and merges duplicates | Staging table only |
| 4 | `legacy:import` | Saves clean and approved rows into the real tables | Real tables, and the row's status |

- **Only staging reads the CSV files.** Every later step, and every re-run, works from the staging table.
- **Always in order:** clients, then experts, then projects, in every command, so a project's client is always handled first.
- **One entity at a time:** `--entity client|expert|project` runs a command for one entity only. With no `--entity`, it runs all three in order.
- **Preview:** `--dry-run` on analyse, fix and import runs every rule and prints what would happen, but saves nothing.
- **Re-runs are safe.** Any command can be run again. Staging the same files again doesn't add rows twice, and rows already imported are never touched again.

## The staging table

Every CSV row becomes one row in `import_rows`, even if it is broken. It keeps:

- which entity and file it came from, its line and its old CRM ID (empty if the row had none)
- `raw`: the record exactly as it was in the file
- `cleaned`: the record after fixes, empty until fix runs. Later steps use `cleaned` when it is set, otherwise `raw`.
- `status` (below)
- `issues`: everything found wrong with the row (below)
- for a duplicate, the row it was merged into
- once imported, the ID of the record it became
- how many times it was run, and when last

**Statuses**

| Status | Meaning | Set by |
|---|---|---|
| `staged` | Read from the file, not checked yet | stage |
| `clean` | Checked, nothing to fix. Imported as is | analyse |
| `needs_fix` | Checked, has issues | analyse |
| `approved` | Every issue is fixed | fix |
| `imported` | Saved to the real tables | import |
| `failed` | Can't be used at all | stage or analyse |
| `merged` | A duplicate, merged into another row. Never imported | fix |

**Failed** rows are lines that can't be read (broken quotes), rows with no old CRM ID, and experts with no email (nobody can reach them to check their data). They stay in the table and can be retried once someone sets their `cleaned` record.

**Issues.** Each issue holds the column, the raw value, what is wrong, the cleaned value (if there is one), the rule that found it, whether the fix is certain, and whether it was applied.

## Certain fixes and guesses

- **Certain:** the rule has only one possible answer. Fix applies it without asking. Examples: a rate written `$450` or `60,000 yen`, `4.5k`, a known spelling of a picklist value (`U.K.`, `Pharma`, `PE`, `active`), a date in another format that can only be read one way, stray spaces, garbled accents (`JosÃ©`), and a `created_at` with an offset or zone name.
- **Guess:** more than one answer is possible. Fix applies it only when told to, by issue type or for one row (`legacy:fix --accept company_spelling,duplicate_email,105319:duplicate_name`). A person turns a guess down the same way with `--reject`: it is never applied and no longer holds the row back. Examples: a company with a close spelling, a likely duplicate expert, a close PM email, a date like `03/04/2019` that could be read either way.
- **No fix:** some issues have nothing to suggest, such as a blank phone, a blank rate, a missing client or an impossible date (`31/02/2018`). The row stays `needs_fix` until someone sets its `cleaned` record.
- Until a review screen exists, a person changes `cleaned` in the database and runs analyse again.

## Rules by entity

**Values (all files)**
- Values the database requires must be there: an expert's name, email, phone, rate and currency, a contact's name, email and phone. A blank one is an issue with no fix.
- Emails and phones must be valid.
- A rate can't have more decimals than its currency allows (database.md).
- Picklists (sector, country, client type, project status) are mapped through fixed lists of known spellings. A spelling not on the list is an issue with no fix.
- `created_at` is saved in UTC. With an offset or zone name it is converted (certain). With no zone it is read as UTC (certain, but noted as an issue).

**Clients**
- The contacts on a client row become its contacts.

**Experts**
- Sectors come from a fixed list of sectors. The import loads this list into `sectors`. An expert needs at least one.
- The employment text is split into roles: company, job title, start and end date. A role that can't be read, or that ends before it starts, is an issue with no fix.
- Compliance (terms date and conflict check) is imported as it is. Blank means not recorded, which is allowed. The CO who recorded it is left empty, and the time it was recorded is the import time. The daily job sets the Expiring soon badge on its next run.
- **Duplicates are never merged on their own.** A later row with the same email (in any case), the same phone or a similar name to an earlier row is a guess: "merge into row X". When accepted, the later row becomes `merged` and points at the earlier row, which takes its values for any blanks it has. The earlier row keeps its own values where both have one. If the earlier row is already imported, it takes nothing, and the merged row points at the same record.

**Companies**
- Companies come from the employment text and the project restrictions.
- A name matches a company when it is the company's name or one of its other names, or the same name without a legal ending (such as Inc, Corporation, AG, GmbH, Ltd, plc, S.A. or a leading "The"). These are certain.
- Companies start empty, so most names are matched against the other names in the same run. Of two names that match, the one used most is the company, and on a tie the one seen first.
- A close spelling is a guess. Once accepted, the spelling is saved as another name for the company, so later rows with it match for certain.
- A name that matches nothing becomes a new company (certain).
- Other names, such as an abbreviation or the old name after a rebrand, can't be found by these rules. They become new companies unless someone fixes them.

**Projects**
- The client must be a staged client row that hasn't failed. A missing client is an issue with no fix.
- The main contact must match one of the client's contacts by name. A close spelling is a guess.
- The owning PM is found by email:
  - same email (in any case) as a PM user: that user (certain)
  - the email belongs to a user who isn't a PM: an issue with no fix
  - an email close to a user's or another owner's email: a guess, "use this email". Between two owner emails, the one used on more projects is suggested. It is never applied on its own: a person decides whether it is the same PM or a new one.
  - no match: a new PM user with the owner's name and email (certain). They get a random password that is never shown, so they can't sign in until an Admin sets one.
- Restricted companies follow the company rules.
- A project whose client isn't imported yet is skipped and tried again on the next run.

## Import

- Saves each record with its children together, or not at all: a client with its contacts, an expert with their sectors and roles, a project with its restricted companies.
- Import creates new companies, other names and PM users. Stage, analyse and fix never write to the real tables.
- The old `created_at` is kept.
- After import, a row merged into another one points at the same record.

## Checking the import

`legacy:score` compares the results with `ground-truth.json` from the generator: duplicates found and missed, wrong merges, defects found and missed, and rows failed correctly. It prints the report and saves it as `score.csv` beside the ground truth. It writes nothing to the database.

## Not in version 1

- A screen to review issues, accept fixes and edit records.
- Running the import as a background job (BullMQ). For now it runs only as commands.
- Updating records that changed in the old CRM after they were imported.
- A committed list of companies' other names.

## Open questions

None.
