# Tasks

Implementation tasks, in build order. Each one solves one problem and says what, why and how.

| ID | Task | Status | Depends on |
|---|---|---|---|
| [TASK-001](done/TASK-001-project-setup.md) | Project setup, lint and format, and config | Done | None |
| [TASK-002](done/TASK-002-prisma-setup.md) | Prisma connection to Postgres | Done | TASK-001 |
| [TASK-003](done/TASK-003-express-app.md) | Express app: logging, errors and health check | Done | TASK-001 |
| [TASK-004](done/TASK-004-tests-ci.md) | Tests and CI | Done | TASK-002, TASK-003 |
| [TASK-005](done/TASK-005-bullmq-worker.md) | BullMQ worker and daily compliance job | Done | TASK-002, TASK-003, TASK-015 |
| [TASK-006](done/TASK-006-auth-tables.md) | Roles and users tables | Done | TASK-002 |
| [TASK-007](done/TASK-007-seeder.md) | Seeder for roles and one account per role | Done | TASK-006 |
| [TASK-008](done/TASK-008-sign-in.md) | Sign-in | Done | TASK-007 |
| [TASK-009](done/TASK-009-auth-step-me.md) | Auth step and current user | Done | TASK-008 |
| [TASK-010](TASK-010-sign-out.md) | Sign-out | To do | TASK-009 |
| [TASK-011](done/TASK-011-require-role.md) | Role check on routes | Done | TASK-009 |
| [TASK-012](done/TASK-012-lookup-tables.md) | Companies and sectors tables with a starter list | Done | TASK-007 |
| [TASK-013](done/TASK-013-companies-api.md) | Sectors and companies API | Done | TASK-011, TASK-012 |
| [TASK-014](done/TASK-014-experts.md) | Expert profile and employment history | Done | TASK-011, TASK-012 |
| [TASK-015](done/TASK-015-compliance.md) | Record compliance | Done | TASK-014 |
| [TASK-016](done/TASK-016-expert-search.md) | Expert list and search | Done | TASK-014, TASK-015 |
| [TASK-017](done/TASK-017-clients.md) | Client accounts and contacts list | Done | TASK-011 |
| [TASK-018](TASK-018-logs-table.md) | Logs table and audit row helper | To do | TASK-002 |
| [TASK-019](done/TASK-019-projects.md) | Projects: list, details and update (status, budget) | Done | TASK-013, TASK-017 |
| [TASK-020](done/TASK-020-demo-seeders.md) | Demo data: 10 experts, clients and projects | Done | TASK-015, TASK-017, TASK-019 |
| [TASK-021](done/TASK-021-pipeline.md) | Add an expert to a project and show the pipeline | Done | TASK-014, TASK-019 |
| [TASK-022](done/TASK-022-stage-moves.md) | Move an expert through the pipeline | Done | TASK-015, TASK-021 |
| [TASK-023](done/TASK-023-book-call.md) | Book a call | Done | TASK-021, TASK-022 |
| [TASK-024](done/TASK-024-complete-call.md) | Complete a call | Done | TASK-023 |
| [TASK-025](done/TASK-025-void-call.md) | Void a booked call when the expert leaves the project | Done | TASK-023 |
| [TASK-026](done/TASK-026-budget-use.md) | Show credits used and over budget on projects | Done | TASK-024 |
| [TASK-027](TASK-027-legacy-clean-data.md) | Generate clean legacy CSV files from a seed | QA | TASK-001 |
| [TASK-028](TASK-028-legacy-duplicates.md) | Plant duplicate people and company name variants | QA | TASK-027 |
| [TASK-029](TASK-029-legacy-bad-values.md) | Plant bad values, broken references and rows to reject | QA | TASK-028 |
| [TASK-030](TASK-030-legacy-owner-emails.md) | Add owner emails to projects and plant close variants | To do | TASK-029 |
| [TASK-031](TASK-031-legacy-stage.md) | Stage the old CRM files into import_rows | To do | TASK-030 |
| [TASK-032](TASK-032-legacy-analyse-values.md) | Analyse staged rows: values and picklists | To do | TASK-031 |
| [TASK-033](TASK-033-legacy-analyse-matching.md) | Analyse staged rows: companies, duplicates and project links | To do | TASK-032 |
| [TASK-034](TASK-034-legacy-fix.md) | Apply fixes and merge duplicates in import_rows | To do | TASK-033 |
| [TASK-035](TASK-035-legacy-import.md) | Import approved rows and score the result | To do | TASK-034 |
