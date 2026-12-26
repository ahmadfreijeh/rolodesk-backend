import type { JobsOptions, RepeatOptions } from 'bullmq';
import { logger } from '../lib/logger.js';
import { flagExpiringCompliance } from '../services/experts.service.js';

export const COMPLIANCE_QUEUE = 'compliance';
export const COMPLIANCE_JOB = 'flag-expiring-compliance';

// Every day at 06:00 UTC (PRD 05).
export const COMPLIANCE_SCHEDULE: RepeatOptions = { pattern: '0 6 * * *', tz: 'UTC' };

// 3 attempts in total, waiting 1 minute, then 2.
export const COMPLIANCE_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 60_000 },
};

export async function runComplianceJob(): Promise<void> {
  const flagged = await flagExpiringCompliance();
  for (const { expertId, expiresOn } of flagged) {
    logger.info({ expertId, expiresOn }, 'Expert compliance expiring soon');
  }
  logger.info({ flagged: flagged.length }, 'Compliance check finished');
}
