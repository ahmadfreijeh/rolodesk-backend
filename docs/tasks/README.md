# Tasks

Implementation tasks, in build order. Each one solves one problem and says what, why and how.

| ID | Task | Status | Depends on |
|---|---|---|---|
| [TASK-001](done/TASK-001-project-setup.md) | Project setup, lint and format, and config | Done | None |
| [TASK-002](done/TASK-002-prisma-setup.md) | Prisma connection to Postgres | Done | TASK-001 |
| [TASK-003](done/TASK-003-express-app.md) | Express app: logging, errors and health check | Done | TASK-001 |
| [TASK-004](done/TASK-004-tests-ci.md) | Tests and CI | Done | TASK-002, TASK-003 |
| [TASK-005](TASK-005-bullmq-worker.md) | BullMQ worker and daily compliance job | QA | TASK-002, TASK-003, TASK-015 |
| [TASK-006](done/TASK-006-auth-tables.md) | Roles and users tables | Done | TASK-002 |
| [TASK-007](done/TASK-007-seeder.md) | Seeder for roles and one account per role | Done | TASK-006 |
| [TASK-008](done/TASK-008-sign-in.md) | Sign-in | Done | TASK-007 |
| [TASK-009](done/TASK-009-auth-step-me.md) | Auth step and current user | Done | TASK-008 |
| [TASK-010](TASK-010-sign-out.md) | Sign-out | To do | TASK-009 |
| [TASK-011](done/TASK-011-require-role.md) | Role check on routes | Done | TASK-009 |
| [TASK-012](TASK-012-lookup-tables.md) | Companies and sectors tables with a starter list | QA | TASK-007 |
| [TASK-013](TASK-013-companies-api.md) | Sectors and companies API | QA | TASK-011, TASK-012 |
| [TASK-014](TASK-014-experts.md) | Expert profile and employment history | QA | TASK-011, TASK-012 |
| [TASK-015](TASK-015-compliance.md) | Record compliance | QA | TASK-014 |
| [TASK-016](TASK-016-expert-search.md) | Expert list and search | QA | TASK-014, TASK-015 |
| [TASK-017](TASK-017-clients.md) | Client accounts and contacts list | QA | TASK-011 |
| [TASK-018](TASK-018-logs-table.md) | Logs table and audit row helper | To do | TASK-002 |
| [TASK-019](TASK-019-projects.md) | Projects: list, details and update (status, budget) | QA | TASK-013, TASK-017 |
| [TASK-020](TASK-020-demo-seeders.md) | Demo data: 10 experts, clients and projects | QA | TASK-015, TASK-017, TASK-019 |
| [TASK-021](TASK-021-pipeline.md) | Add an expert to a project and show the pipeline | QA | TASK-014, TASK-019 |
| [TASK-022](TASK-022-stage-moves.md) | Move an expert through the pipeline | QA | TASK-015, TASK-021 |
| [TASK-023](TASK-023-book-call.md) | Book a call | QA | TASK-021, TASK-022 |
| [TASK-024](TASK-024-complete-call.md) | Complete a call | QA | TASK-023 |
| [TASK-025](TASK-025-void-call.md) | Void a booked call when the expert leaves the project | QA | TASK-023 |
| [TASK-026](TASK-026-budget-use.md) | Show credits used and over budget on projects | QA | TASK-024 |
| [TASK-027](TASK-027-legacy-clean-data.md) | Generate clean legacy CSV files from a seed | QA | TASK-001 |
| [TASK-028](TASK-028-legacy-duplicates.md) | Plant duplicate people and company name variants | QA | TASK-027 |
| [TASK-029](TASK-029-legacy-bad-values.md) | Plant bad values, broken references and rows to reject | QA | TASK-028 |
