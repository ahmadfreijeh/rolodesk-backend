# T004: Daily job with BullMQ and Redis

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

A compliance job must run once a day at 06:00 UTC in the background. It flags experts whose compliance expires within 30 days (PRD 05). More background jobs may come later. The import from the old CRM runs as commands for now and may move to a job later (T010).

## Decision

Run the daily job with **BullMQ**, backed by **Redis**, as a repeating job at 06:00 UTC. The job calls the service layer directly (T001), so it uses the same compliance rules as the API.

The BullMQ worker runs in its **own process** (`src/worker.ts`, started with `npm run worker`), not inside the API process.

## Why

- **Retries and visibility.** A failed run is retried, and the state of each job can be inspected.
- **Room for more jobs.** We expect more background jobs later.
- **Familiar.** We already know BullMQ.
- **Separate process.** API restarts and scaling don't affect jobs.

## Alternatives considered

- **node-cron.** Simpler and needs no extra service, but it has no retries and doesn't show job state.
- **Worker inside the API process.** One thing to run, but the API and the jobs can't be scaled or restarted apart.

## Trade-offs

- Redis is a new service to run, monitor and back up. For now it is used only for this job. Login stores nothing in Redis (T009).
- If Redis is down, the job doesn't run.
- For a single daily job, this is more setup than strictly needed.
- Two processes to run and deploy: the API and the worker.

## Changed

- 2026-12-25: The worker runs in its own process, not inside the API — chosen while planning the scaffolding, so API restarts and scaling don't affect jobs.
