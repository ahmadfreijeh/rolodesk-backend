# TASK-005: BullMQ worker and daily compliance job

- **Status:** Done
- **Depends on:** TASK-002, TASK-003, TASK-015
- **Sources:** [PRD 05](../../prd/05-daily-job-logs.md), [T004](../../engineering/tdr/T004-daily-job-bullmq.md), [architecture.md](../../engineering/architecture.md#daily-job), [database.md](../../engineering/database.md)

## What

A worker process, started with `npm run worker`, that connects to Redis and runs BullMQ jobs. Its first job is the daily compliance check: every day at 06:00 UTC it sets the **Expiring soon** badge on experts whose compliance runs out within 30 days.

## Why

The team needs a warning before an expert's compliance runs out (PRD 05). The job runs apart from the API so restarts and scaling don't affect it (T004).

## How

**Worker**

- Install BullMQ and ioredis.
- `src/lib/redis.ts`: the Redis connection from `REDIS_URL`.
- `src/worker.ts`: connects to Redis, schedules the daily job, starts the BullMQ worker, and logs with the Pino logger from TASK-003. If Redis is down at start-up, it logs an error and exits with code 1.
- Script: `worker` (tsx, with `--env-file`) for local. `npm run build` already compiles `src/worker.ts` to `dist/worker.js`.
- Add `npm run worker` to the README Setup section.

**Daily compliance job**

- `src/jobs/compliance.job.ts`: the queue name, the schedule (`0 6 * * *`, UTC), the retry options and the function that runs the job. It calls the service, then logs one line for each flagged expert (`expertId` and `expiresOn`) and one summary line.
- **Schedule:** a BullMQ job scheduler with a fixed ID, so restarting the worker never adds a second one.
- **Service** (`experts.service.ts`): `flagExpiringCompliance(now)`. An expert is flagged when `complianceStatus` is `complete` and the anniversary of `terms_signed_at` is at most 30 days after today (UTC). Flagged experts get `expiring_soon = true`. Every other expert who still has the badge gets `expiring_soon = false`.
- **Repository** (`experts.repository.ts`): reads and writes for the above, leaving out deleted experts. The write that sets the badge only applies if the terms date and conflict check haven't changed since they were read, so a CO renewing compliance during the run doesn't get the badge back.

**Done when:**

- `npm run worker` starts, logs that it connected to Redis, and keeps running; it exits with an error log if Redis is down.
- Restarting the worker leaves exactly one schedule, with the next run at 06:00 UTC.
- With a fixed clock, an expert whose compliance expires in 1 or 30 days is flagged. One that expires in 31 days, expires today, failed the conflict check or has nothing recorded is not.
- An expert who already has the badge and is still in the window is reported again on the next run.
- An expert with the badge whose compliance has expired loses it on the next run.
- Each flagged expert gets one log line.
- A failed run is tried 3 times in total, 1 then 2 minutes apart, and each failure is logged.

## Decisions

- Worker in its own process (T004).
- Redis connection in `src/lib/redis.ts`, job definitions in `src/jobs/`.
- 2026-12-26: The daily compliance job is part of this task, not a later one.
- 2026-12-26: The job clears the badge from experts who are no longer in the 30-day window, so an expired expert doesn't keep showing Expiring soon.
- 2026-12-26: 3 attempts in total, with waits of 1 and 2 minutes. After that, the next run is the next day.
- 2026-12-26: Filtering `GET /experts` by the badge (PRD 05) is not in this task. It needs its own task.
- "Within the next 30 days" includes day 30.
- Log lines hold the expert's ID, not their name or email.
- 2026-12-26: The job reads and updates experts 50 at a time, in ID order, instead of loading them all at once. It is still one job, so a retry starts again from the first chunk.

## Open questions

- None

## QA

- **Built:**
  - `src/worker.ts` (connects to Redis, schedules and runs the job)
  - `src/lib/redis.ts` (Redis connection)
  - `src/jobs/compliance.job.ts` (queue name, schedule, retries, `runComplianceJob`)
  - `src/services/experts.service.ts` (`flagExpiringCompliance`)
  - `src/repositories/experts.repository.ts` (`findExpiryCandidates`, `setExpiringSoon`, `clearExpiringSoon`)
  - `src/types/experts.types.ts` (`ExpiryCandidate`, `ExpiringExpert`)
  - `src/lib/dates.ts` (`addDays`)
  - `package.json` (`worker` script, `bullmq`, `ioredis`), `README.md`, `CLAUDE.md`, `architecture.md`, `database.md`
- **Checks:** lint pass, typecheck pass, tests pass (160, none new), build pass
- **Tests written:** None. The worker was run against a temporary Redis and Postgres: start-up with Redis down, restart, the 30-day window, clearing and the 3 attempts all behaved as described. The retries there used a 1 second wait, not the real 1 and 2 minutes.
- **API file:** no endpoint changes. Updated the `Compliance.expiringSoon` description, and corrected `endDate` on `PATCH /experts/{id}/employments/{employmentId}` (missing means unchanged, not current).

**Known limit**

- If the worker is down at 06:00 UTC, that day's run is skipped: starting it later schedules the next 06:00. The next run catches up on the badges.

**Manual test steps**

1. Setup: Redis and Postgres running, database seeded (`npm run seed`). Run `npm run worker`. Expected: logs "Connected to Redis" and "Worker started", and keeps running.
2. Stop the worker, stop Redis, and run `npm run worker` again. Expected: an error log and exit code 1. Start Redis again.
3. Start, stop and start the worker, then run `redis-cli ZRANGE bull:compliance:repeat 0 -1 WITHSCORES`. Expected: one entry, `flag-expiring-compliance`, with the next 06:00 UTC in milliseconds.
4. In psql, set `conflict_check_passed = true` on four experts and set `terms_signed_at` so that compliance expires in 1, 30, 31 and 0 days (for example `(now() at time zone 'utc')::date + 30 - interval '1 year'`). Set `expiring_soon = true` on the last two.
5. With the worker running, trigger the job by hand from the repo root:

   ```bash
   node --input-type=module -e "import { Queue } from 'bullmq'; const q = new Queue('compliance', { connection: { host: 'localhost', port: 6379 } }); await q.add('manual', {}); await q.close();"
   ```

   Expected: `expiring_soon` is true for 1 and 30 days, and false for 31 and 0 days. The worker logs one line for each flagged expert, with `expertId` and `expiresOn`, then "Compliance check finished" with the count.
6. Trigger it again. Expected: the same experts are logged again.
7. On an expert in the window, set `conflict_check_passed = false`, or set both compliance fields to null, and trigger again. Expected: not flagged, and the badge is cleared.
8. As CO, `PUT /experts/:id/compliance` with today's date on a flagged expert. Expected: `expiringSoon: false`. Trigger the job again: it stays false.
9. Retries: stop Postgres, then trigger the job with `await q.add('manual', {}, { attempts: 3, backoff: { type: 'exponential', delay: 60000 } })`. Expected: three "Job failed" logs with `attempt` 1, 2 and 3, 1 then 2 minutes apart.
