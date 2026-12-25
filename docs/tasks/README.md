# Tasks

Implementation tasks, in build order. Each one solves one problem and says what, why and how.

| ID | Task | Status | Depends on |
|---|---|---|---|
| [TASK-001](done/TASK-001-project-setup.md) | Project setup, lint and format, and config | Done | None |
| [TASK-002](done/TASK-002-prisma-setup.md) | Prisma connection to Postgres | Done | TASK-001 |
| [TASK-003](done/TASK-003-express-app.md) | Express app: logging, errors and health check | Done | TASK-001 |
| [TASK-004](done/TASK-004-tests-ci.md) | Tests and CI | Done | TASK-002, TASK-003 |
| [TASK-005](TASK-005-bullmq-worker.md) | BullMQ worker process | To do | TASK-002, TASK-003 |
