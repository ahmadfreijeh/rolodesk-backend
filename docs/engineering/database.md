# Database

The data model for version 1, based on PRDs 01 to 05 and the TDRs. The database is Postgres, accessed through Prisma in the repository layer only (T001, T003). Nothing is ever hard deleted (T007).

## ERD

The model is shown as one overview, then one diagram per area with the fields.

To keep the diagrams readable:

- `created_at` and `updated_at` are left out. Every table has them (see [Common columns](#common-columns)).
- Links that only record who did something (such as `booked_by_id` or `changed_by_id`) are shown as fields marked `→ users`, not as lines.
- A table that belongs to another area appears as an empty box.

### Overview

```mermaid
erDiagram
    roles ||--o{ users : ""
    roles ||--o{ role_permissions : ""
    users ||--o{ projects : "owns"

    experts ||--o{ employments : ""
    experts ||--o{ expert_sectors : ""
    companies ||--o{ employments : ""
    companies ||--o{ company_aliases : ""
    sectors ||--o{ expert_sectors : ""

    client_accounts ||--o{ contacts : ""
    client_accounts ||--o{ projects : ""
    projects ||--o{ project_restricted_companies : ""
    companies ||--o{ project_restricted_companies : ""

    projects ||--o{ pipeline_entries : ""
    experts ||--o{ pipeline_entries : ""
    pipeline_entries ||--o| calls : ""
```

`logs` stands alone: it points at any table by name, with no foreign key. So does `import_rows`, the import's staging table (see [Import](#import)).

### Login and access

```mermaid
erDiagram
    roles ||--o{ users : "has"
    roles ||--o{ role_permissions : "grants"
    users |o--o{ logs : "did (null for daily job)"

    roles {
        int id PK
        text name UK "RA, PM, CO, Admin"
    }
    role_permissions {
        int role_id PK, FK
        text url PK "route from code, e.g. /experts"
        bool can_view "default true"
        bool can_add "default false"
        bool can_edit "default false"
        bool can_delete "default false"
    }
    users {
        uuid id PK
        text email UK "unique among non-deleted"
        text password_hash "bcrypt"
        text name
        int role_id FK
        text time_zone "IANA, e.g. Europe/Paris, default UTC"
        int token_version "in the JWT, default 0"
        timestamptz deleted_at
    }
    logs {
        bigint id PK
        uuid user_id FK "null for the daily job"
        text action "e.g. pipeline.stage"
        text entity "table name, e.g. pipeline_entries"
        text entity_id
        jsonb before
        jsonb after
        text request_id "from pino-http (T005)"
    }
```

### Experts

```mermaid
erDiagram
    experts ||--o{ employments : "has"
    companies ||--o{ employments : "employs"
    experts ||--o{ expert_sectors : "works in"
    sectors ||--o{ expert_sectors : "covers"
    companies ||--o{ company_aliases : "also called"

    experts {
        uuid id PK
        text name
        text email
        text phone
        text country
        text time_zone "IANA, null if not known"
        text bio
        numeric hourly_rate "numeric(15,3)"
        char3 currency "ISO 4217"
        date terms_signed_at "set by CO"
        bool conflict_check_passed "set by CO"
        uuid compliance_recorded_by_id FK "→ users"
        timestamptz compliance_recorded_at
        bool expiring_soon "set by daily job"
        timestamptz deleted_at
    }
    employments {
        uuid id PK
        uuid expert_id FK
        int company_id FK
        text job_title
        date start_date
        date end_date "null while current"
        timestamptz deleted_at
    }
    companies {
        int id PK
        text name
        text slug UK "e.g. acme-motors"
    }
    company_aliases {
        int id PK
        int company_id FK
        text name "unique on lower(name)"
    }
    expert_sectors {
        uuid id PK
        uuid expert_id FK
        int sector_id FK
        timestamptz deleted_at
    }
    sectors {
        int id PK
        text name UK
        text slug UK "e.g. automotive"
    }
```

### Clients and projects

```mermaid
erDiagram
    client_accounts ||--o{ contacts : "has"
    client_accounts ||--o{ projects : "orders"
    contacts ||--o{ projects : "main contact for"
    users ||--o{ projects : "owns (PM)"
    projects ||--o{ project_restricted_companies : "restricts"
    companies ||--o{ project_restricted_companies : "restricted in"

    client_accounts {
        uuid id PK
        text name
        text type "consulting, fund, corporate"
        timestamptz deleted_at
    }
    contacts {
        uuid id PK
        uuid account_id FK
        text name
        text email
        text phone
        text time_zone "IANA, null if not known"
        timestamptz deleted_at
    }
    projects {
        uuid id PK
        uuid account_id FK
        uuid main_contact_id FK "same account"
        uuid owner_id FK "a PM"
        text brief
        numeric call_budget_credits "numeric(10,2)"
        text status "Open, Closed"
        timestamptz deleted_at
    }
    project_restricted_companies {
        uuid id PK
        uuid project_id FK
        int company_id FK
        timestamptz deleted_at
    }
```

### Pipeline and calls

```mermaid
erDiagram
    projects ||--o{ pipeline_entries : "has"
    experts ||--o{ pipeline_entries : "is on"
    pipeline_entries ||--o| calls : "has"

    pipeline_entries {
        uuid id PK
        uuid project_id FK "unique with expert_id"
        uuid expert_id FK
        text stage "Sourced ... Withdrawn"
        text reason "Rejected, Withdrawn"
        text time_zone_snapshot "expert's, when added"
        uuid created_by_id FK "→ users, RA who sourced"
        uuid updated_by_id FK "→ users, RA who last moved"
    }
    calls {
        uuid id PK
        uuid pipeline_entry_id FK, UK "one call per expert per project"
        timestamptz starts_at "stored in UTC"
        int planned_minutes
        int actual_minutes
        int billable_minutes
        text status "Pending override, Scheduled, Completed, Void"
        numeric rate_snapshot "numeric(15,3), rate at booking"
        char3 currency_snapshot
        numeric fee_amount "numeric(15,3), rounded to currency"
        numeric credits "numeric(10,2)"
        bool expert_paid
        bool client_charged
        uuid booked_by_id FK "→ users"
        uuid completed_by_id FK "→ users"
        timestamptz completed_at
        uuid override_by_id FK "→ users, owning PM who decided"
        text override_reason
        timestamptz override_at
    }
```

### Import

```mermaid
erDiagram
    import_rows |o--o{ import_rows : "merged into"

    import_rows {
        uuid id PK
        text entity "client, expert, project"
        text file "e.g. experts.csv"
        int line
        text legacy_id "old CRM ID, null if the row has none"
        jsonb raw "the record as it was in the file"
        jsonb cleaned "the record after fixes, null until fix"
        text status "staged ... merged"
        jsonb issues "list of issues, default []"
        uuid merged_into_id FK "→ import_rows, for duplicates"
        uuid record_id "experts, client_accounts or projects id, null until imported"
        int attempts "default 0"
        timestamptz last_run_at
    }
```

## Common columns

- **`created_at` and `updated_at` on every table.** Both are `timestamptz` in UTC and default to `now()`. Prisma's `@updatedAt` sets `updated_at` on every write. On `logs`, which is append-only, rows are never changed, so `updated_at` always equals `created_at`.
- **`deleted_at`** on tables that can be soft deleted (T007).
- **`slug` on companies and sectors.** A unique, URL-safe name such as `acme-motors` or `automotive`, made from the name when the company or sector is created (with a number added if it's taken, such as `acme-motors-2`). Used in URLs and search filters instead of numeric IDs, and to match rows when companies and sectors are loaded again from the old CRM.

## Relationships

### Login and access (PRD 01, T009)

- **roles → users (one to many).** Each user has exactly one role, so the role sits on the user as `role_id`. One role is shared by many users.
- **roles → role_permissions (one to many).** PRD 01 asks for a table listing what each role can use. There is no `permissions` table: the list of URLs is defined in the code. Each `role_permissions` row is one role and one URL, with four flags:

  | Flag | Default | Allows |
  |---|---|---|
  | `can_view` | true | Reading (`GET`) |
  | `can_add` | false | Creating (`POST`) |
  | `can_edit` | false | Changing (`PUT`, `PATCH`) |
  | `can_delete` | false | Soft deleting (`DELETE`, see T007) |

  So a new row gives view-only access unless the seeder turns on more. A role with no row for a URL can't use it at all. `(role_id, url)` is the primary key, so each role has one row per URL.
- **Actions with their own routes.** The flags work per URL, so an action that needs a different role from the rest of the record gets its own URL. Otherwise anyone who can edit the record could do it too:
  - **Compliance:** `PUT /experts/:id/compliance`. Only COs have `can_edit` on it. RAs edit the rest of the expert on `/experts/:id` but have no row for this URL.
  - **Calls** live under their pipeline entry: `POST /projects/:id/pipeline-entries/:entryId/call` books it and `PATCH .../call/complete` completes it. Only RAs use them.
  - **Budget override** (not built yet): `PATCH /projects/:id/pipeline-entries/:entryId/call/override`, where the owning PM approves or rejects a Pending override call. Only PMs can use it, and the service also checks that the PM owns the project.
  - **Paid and charged** (not built yet): `PUT /projects/:id/pipeline-entries/:entryId/call/payment` sets `expert_paid` and `client_charged`. Only PMs can use it, and the service also checks that the PM owns the project. RAs complete calls, but can't use this URL.
- **Roles and their permissions are set by a seeder.** In version 1 nobody changes them in the app. The seeder creates the four roles and their URL rows, and is run again when the list changes. Seeding upserts, so it can run more than once safely.
- **Seeded local accounts.** The seeder also creates one user per role (`ra@`, `pm@`, `co@`, `admin@rolodesk.local`). Each gets a fixed local password (`rolodesk-ra`, `rolodesk-pm`, `rolodesk-co`, `rolodesk-admin`), listed in the README and printed at the end. It refuses to run when `NODE_ENV` is `production`.
- **Time zone.** `users.time_zone` defaults to `UTC` until the user picks their own (PRD 04). `experts.time_zone` and `contacts.time_zone` are null when not known: the old CRM export has none.
- **No sessions table.** Sign-in returns a JWT that lasts 7 days and is not stored (T009). The auth step loads "user + role" by the token's user ID on each request, in one query.
- **`users.token_version`** starts at 0 and is copied into each token. Sign-out (and later a password change) adds 1, so every older token is rejected. It signs the user out on all devices.
- **Deleting a user** sets `deleted_at`. The auth step rejects deleted users, so they are locked out on their next request, but every log row and call that points to them stays (T007).

### Companies and sectors (PRD 03)

- **companies** and **sectors** are lookup tables, first loaded from the old CRM. The old CRM has no company list, so the import takes companies from the experts' employment text and adds each one that isn't in `companies` yet. Users pick from them rather than typing a company into each record. This keeps names consistent, so the restricted company check matches on IDs, not spelling.
- **Companies can't be added in the app for now;** they only come from the import. When adding is built, only RAs can do it. Companies can't be edited or removed in version 1, so they have no `deleted_at` yet. Sectors stay fixed.
- **companies → company_aliases (one to many).** Other names for a company, such as "Acme" for Acme Motors or a misspelling the import has seen, so the import can match a company by any of its names (PRD 06). An alias belongs to one company, and a name can be an alias of only one company (unique on `lower(name)`). Aliases are added by the import only, and can't be edited or removed in version 1, so they have no `deleted_at`.

### Experts (PRD 03)

- **experts ↔ sectors (many to many, through `expert_sectors`).** An expert has one or more sectors, and a sector has many experts. Needed for "search by sector". Removing a sector from an expert soft deletes the row.
- **experts → employments (one to many), employments → companies (many to one).** An expert has a list of roles, each at a company from the list, with a `start_date` and an `end_date`. A role with no `end_date` is current, so there is no separate current flag. This is what the restricted company check reads (only current, non-deleted rows) and what "search by current or past employer" reads. Removing a role soft deletes the row.
- **Imported compliance.** An expert imported from the old CRM keeps its terms date and conflict check, with `compliance_recorded_by_id` null and `compliance_recorded_at` set to the import time (PRD 06).
- **Compliance is stored on the expert, not in its own table.** Each expert has one current compliance state: a terms date and a conflict check result. Only a CO records it, and recording it is the approval (PRD 01), so there is no separate approval step. `compliance_recorded_by_id` and `compliance_recorded_at` say which CO set it and when. "Complete" is worked out from the two fields (terms in the last 12 months and check passed), so it is never stored and can't go stale.
- **`expiring_soon`** is set by the daily job (PRD 05). It is stored, not computed, because the PRD says the job raises the badge and search must filter by it. When a CO records a new terms date, the same write sets it back to false, so the badge clears right away. The job also clears it from experts who are no longer in the 30-day window, such as those whose compliance has expired.

### Clients and projects (PRD 03)

- **client_accounts → contacts (one to many).** A contact belongs to one account.
- **client_accounts → projects (one to many).** A project is for one account.
- **contacts → projects (one to many, as main contact).** The main contact must belong to the project's account. This is enforced in the database with a composite foreign key `(account_id, main_contact_id) → contacts(account_id, id)`, so a project can't point at another client's contact.
- **users → projects (one to many, as owner).** The PM who creates a project owns it. The service checks "is this user the owner" for edits, overrides and paid / charged markers.
- **projects ↔ companies (many to many, through `project_restricted_companies`).** A project has many restricted companies, and a company can be restricted on many projects.
- **Budget changes are logged.** There is no separate table. Every change to `call_budget_credits` writes a log row with `action = 'project.budget'`, who, when, and the old and new value in `before` and `after`. The budget is a decimal, so parts of a credit, such as 2.5, are allowed.
- **Handovers** just change `owner_id`. They aren't recorded for now. If they need to be later, they go in `logs`.

### Pipeline (PRD 02)

- **projects ↔ experts (many to many, through `pipeline_entries`).** This is the core of the CRM. An entry is "this expert on this project" and holds the current stage. A unique key on `(project_id, expert_id)` enforces "an expert can be added to a project only once". Entries are never deleted: an expert leaves a project by moving to Rejected or Withdrawn.
- **Current state on the entry.** `reason` holds the reason for Rejected or Withdrawn, so the current state can be read without the logs. `created_by_id` is the RA who added the expert, and `updated_by_id` is the RA who made the last move. Every move updates `stage`, `updated_by_id` and, when leaving, `reason`.
- **The audit trail lives in `logs`.** There is no separate audit table. Every stage change writes one log row: `action = 'pipeline.stage'`, `entity = 'pipeline_entries'`, the entry's ID, `before = { stage }` with the old stage, and `after = { stage, reason }`. When the entry is created, `before` is null. The move and its log row are written in one transaction (architecture.md).
- **From and to are both saved.** Each row stores the old stage in `before`, so the trail shows who, when, from, to and the reason (PRD 02) without depending on the order of rows. This matters for experts brought in by the import, who don't start at Sourced. Sorting by `created_at` gives the trail in order.
- **Who** is the log row's `user_id`. Moves triggered by calls are logged under the RA who did the call action.

### Import (PRD 06, T010)

- **`import_rows` is the staging table for the old CRM import.** One row per CSV row, broken or not, with the full record in `raw`. Every step after staging reads from here, never from the files.
- **`cleaned`** holds the record after fixes. Later steps use it when it is set, otherwise `raw`. `raw` is never changed.
- **`status`** is a Postgres enum: `staged`, `clean`, `needs_fix`, `approved`, `imported`, `failed`, `merged`. Each command picks its rows by status.
- **`issues`** is a jsonb list. Each item: `column`, `raw`, `issue`, `cleaned`, `applied_rule`, `certain` (the rule has only one answer), `applied` and `rejected` (a guess a person turned down).
- **`merged_into_id`** points at the `import_rows` row a duplicate was merged into. Only `merged` rows have it.
- **`record_id`** is the ID of the record the row became, once imported. A merged row gets the same `record_id` as the row it was merged into. It has no foreign key, because it points at one of three tables, chosen by `entity`.
- **One row per old record.** `(entity, legacy_id)` is unique where `legacy_id` is set. A row with no ID is unique on `(file, line)`, so staging the same files again doesn't add rows twice.
- **No `deleted_at`.** Staged rows are never deleted. Contacts have no row of their own: they are part of their client's row.

### Logs

- **users → logs (one to many).** A general audit log for database transactions. For now it holds the pipeline audit trail and budget changes. When another transaction needs an audit record later, the service adds a log row in the same transaction, so the change and its log succeed or fail together.
- **What a row holds:** who did it (`user_id`, null when the daily job did it), what (`action`), which record (`entity` and `entity_id`), the record before and after as `jsonb`, and the request ID (T005), so a log row can be matched to the request's log lines.
- **No foreign key to the record.** `entity` and `entity_id` are plain text, so one table can point at any table.
- **Append-only.** Rows are never changed or deleted. Passwords and hashes are never written into `before` or `after` (PRD 05).
- **Fast lookups.** An index on `(entity, entity_id, created_at)` makes "the history of this record, in order" a quick read.
- **Viewing.** RAs and PMs see an entry's pipeline log rows as its audit trail (PRD 02). Other log rows are for the team.

### Calls and billing (PRD 04)

- **pipeline_entries → calls (one to zero or one).** A call is always for one expert on one project, so it hangs off the pipeline entry rather than off the expert and project separately. A unique key on `pipeline_entry_id` enforces "one call per project in version 1". Removing that unique key is all it takes to allow follow-up calls later.
- **Budget overrides live on the call** (not built yet). When an RA books a call that goes over budget, the call is saved with `status = 'Pending override'` and the expert stays Selected. The owning PM approves it with a reason, and the call becomes Scheduled and the expert moves to Scheduled, or rejects it, and the call becomes Void. Who decided, why and when are saved on the call as `override_by_id`, `override_reason` and `override_at`. These fields are empty for calls booked within budget. Until the override is built, a booking over budget is simply blocked.
- **Money in any currency.** Rates and fees are `numeric(15,3)`, enough for currencies with 0, 2 or 3 decimals. The service rounds each fee to its currency's decimals, taken from ISO 4217 data in the code: JPY 1500, EUR 225.00, KWD 12.345. A rate can't have more decimals than its currency allows. Rates can't be entered in the app for now, so the import must check this.
- **Time zone snapshot on the pipeline entry.** `time_zone_snapshot` copies the expert's time zone when they are added to the project, so a later change to their profile doesn't change it here. If it was not known then, reads use the expert's current time zone.
- **Snapshots on the call.** `rate_snapshot` and `currency_snapshot` copy the expert's rate when the call is booked, so a rate change after booking doesn't change the call's fee. `billable_minutes`, `fee_amount` and `credits` are saved at booking from the planned length, worked out again from the actual length at completion (a completed call is final), and cleared when the call is voided. Calls booked before this change have no snapshot, and take the expert's current rate when completed.
- **Budget check.** The service sums `credits` of Completed calls plus planned credits of Scheduled calls for the project. Void calls are left out. This sum runs inside the booking transaction so two RAs can't both book past the budget at the same time.

## Deleting records (T007)

- **No hard deletes.** Deleting a record sets its `deleted_at`. Reads leave out deleted rows unless they ask for them, for example to show who made an old log entry.
- **Cascades only to what belongs to the parent.** The service soft deletes the children in the same transaction:

| Deleting | Also soft deletes | Left as is |
|---|---|---|
| User | Nothing | Projects they own, pipeline entries, calls, logs |
| Expert | Employments, expert sectors | Pipeline entries, calls, logs |
| Client account | Contacts | Projects and their calls |
| Project | Restricted companies | Pipeline entries, calls, logs |

- **Never cascades to money or history.** Pipeline entries, calls, fees and logs have no `deleted_at`. They can't be deleted at all.
- **Deleted records stay referenced.** A project still points to its deleted account or contact, and a call still points to its deleted expert, so past fees and credits keep their full context.

## Rules the database enforces

The services hold the business rules (T001), but the database backs up the ones that must never break:

| Rule | How |
|---|---|
| Expert added to a project once | Unique `(project_id, expert_id)` on `pipeline_entries` |
| One call per expert per project | Unique `pipeline_entry_id` on `calls` |
| Main contact is from the project's account | Composite foreign key on `projects` |
| No hard deletes | The app's database user has no `DELETE` grant on any table. Foreign keys use `ON DELETE RESTRICT` |
| Logs can't be changed | No `UPDATE` grant on `logs` |
| Valid stages and statuses | Postgres enums |
| No negative budget, rate or length | `CHECK` constraints |
| Unique emails for active users | Unique index on `lower(email) WHERE deleted_at IS NULL` |
| No duplicate links | Unique `(expert_id, sector_id)` and `(project_id, company_id)` `WHERE deleted_at IS NULL` |
| A company name means one company | Unique index on `lower(name)` on `company_aliases` |
| An old record is staged once | Unique `(entity, legacy_id)` `WHERE legacy_id IS NOT NULL`, and `(file, line)` `WHERE legacy_id IS NULL`, on `import_rows` |

## Why Postgres

- **The data is relational.** Almost every table points at another: experts, projects, pipeline entries, calls. The common questions ("total credits on this project", "is this expert's current employer restricted here") are joins. A relational database fits this better than a document store.
- **Transactions.** A pipeline move and its log row, a completed call and the expert moving to Completed, or a soft delete and its cascade must succeed or fail together. Postgres transactions handle this, and row locks (`SELECT ... FOR UPDATE`) stop two bookings from going over budget at once.
- **Strong constraints.** Unique keys, partial unique indexes, composite foreign keys, `CHECK`s, enums and per-table grants let the database guard the rules that matter most, even if a bug slips into a service.
- **Exact money and time.** `numeric` stores fees in any currency, credits and budgets (such as 0.75 or 2.5) without rounding errors. `timestamptz` stores call times in UTC, and each user's time zone is applied when showing them (PRD 04).
- **Search without a new service.** `ILIKE` and the `pg_trgm` extension cover partial name matching, such as "Joh" finding "John Smith" (PRD 03, open question 4), without adding Elasticsearch.
- **One store for app data.** Login needs no store of its own (T009), so there is one database to run and back up. Redis is used only for the daily job (T004).
- **Works well with Prisma and the team knows it** (T003).

**Trade-offs**

- Schema changes need migrations, which is slower than a schemaless store while the PRDs are still changing.
- Some checks (grants, partial unique indexes, composite keys, `pg_trgm`) go beyond what Prisma's schema expresses, so they need hand-written SQL in migrations.

## Open points

- **Who can delete what** (PRD 03, open question 7). The data model supports soft deleting experts, clients, contacts and projects, but the PRDs don't yet say which roles can. Until they do, there are no delete actions for these records.
