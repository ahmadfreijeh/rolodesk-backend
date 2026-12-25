# TASK-005: BullMQ worker process

- **Status:** To do
- **Depends on:** TASK-002, TASK-003
- **Sources:** [T004](../engineering/tdr/T004-daily-job-bullmq.md), [architecture.md](../engineering/architecture.md#daily-job)

## What

A worker process, started with `npm run worker`, that connects to Redis and is ready to run BullMQ jobs. No jobs yet.

## Why

The daily compliance job (PRD 05) and later jobs run in the worker. It runs apart from the API so restarts and scaling don't affect jobs (T004).

## How

- Install BullMQ and ioredis.
- `src/lib/redis.ts`: the Redis connection from `REDIS_URL`.
- `src/jobs/`: where job definitions will go. Empty for now.
- `src/worker.ts`: connects to Redis, starts BullMQ with no jobs, and logs with the Pino logger from TASK-003.
- Scripts: `worker` (tsx, with `--env-file`) for local, and a build entry so `dist/worker.js` exists.
- Add `npm run worker` to the README Setup section.

**Done when:**

- `npm run worker` starts, logs that it connected to Redis, and keeps running; it exits with an error log if Redis is down.

## Decisions

- Worker in its own process (T004).
- Redis connection in `src/lib/redis.ts`, job definitions in `src/jobs/`.

## Open questions

- None
