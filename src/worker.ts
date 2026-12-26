import { Queue, Worker } from 'bullmq';
import {
  COMPLIANCE_JOB,
  COMPLIANCE_JOB_OPTIONS,
  COMPLIANCE_QUEUE,
  COMPLIANCE_SCHEDULE,
  runComplianceJob,
} from './jobs/compliance.job.js';
import { logger } from './lib/logger.js';
import { redis } from './lib/redis.js';

redis.on('error', (err) => logger.error({ err }, 'Redis error'));

try {
  await redis.connect();
  logger.info('Connected to Redis');

  // The fixed ID means a restart updates the schedule instead of adding one.
  const queue = new Queue(COMPLIANCE_QUEUE, { connection: redis });
  queue.on('error', (err) => logger.error({ err }, 'Queue error'));
  await queue.upsertJobScheduler(COMPLIANCE_JOB, COMPLIANCE_SCHEDULE, {
    name: COMPLIANCE_JOB,
    opts: COMPLIANCE_JOB_OPTIONS,
  });

  const worker = new Worker(COMPLIANCE_QUEUE, runComplianceJob, { connection: redis });
  worker.on('error', (err) => logger.error({ err }, 'Worker error'));
  worker.on('failed', (job, err) =>
    logger.error({ err, job: job?.name, attempt: job?.attemptsMade }, 'Job failed'),
  );
  await worker.waitUntilReady();
  logger.info('Worker started');
} catch (err) {
  logger.fatal({ err }, 'Worker failed to start');
  process.exit(1);
}
