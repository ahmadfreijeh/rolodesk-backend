# Tasks

Implementation tasks, in build order. Each one solves one problem and says what, why and how.

| ID | Task | Status | Depends on |
|---|---|---|---|
| [TASK-001](done/TASK-001-project-setup.md) | Project setup, lint and format, and config | Done | None |
| [TASK-002](done/TASK-002-prisma-setup.md) | Prisma connection to Postgres | Done | TASK-001 |
| [TASK-003](done/TASK-003-express-app.md) | Express app: logging, errors and health check | Done | TASK-001 |
| [TASK-004](done/TASK-004-tests-ci.md) | Tests and CI | Done | TASK-002, TASK-003 |
| [TASK-005](TASK-005-bullmq-worker.md) | BullMQ worker process | To do | TASK-002, TASK-003 |
| [TASK-006](done/TASK-006-auth-tables.md) | Roles and users tables | Done | TASK-002 |
| [TASK-007](done/TASK-007-seeder.md) | Seeder for roles and one account per role | Done | TASK-006 |
| [TASK-008](done/TASK-008-sign-in.md) | Sign-in | Done | TASK-007 |
| [TASK-009](done/TASK-009-auth-step-me.md) | Auth step and current user | Done | TASK-008 |
| [TASK-010](TASK-010-sign-out.md) | Sign-out | To do | TASK-009 |
