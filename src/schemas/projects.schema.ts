import { z } from 'zod';
import { FINAL_STAGES, PIPELINE_STAGES, PROJECT_STATUSES } from '../types/projects.types.js';
import { pagingQuery } from './paging.schema.js';

const status = z.enum([PROJECT_STATUSES.open, PROJECT_STATUSES.closed]);

export const projectParams = z.object({ id: z.uuid() });

export const listProjectsQuery = pagingQuery.extend({
  status: status.optional(),
});

export const addPipelineEntryBody = z.object({ expertId: z.uuid() });

export const pipelineEntryParams = z.object({ id: z.uuid(), entryId: z.uuid() });

// Every stage is accepted here so the service can say why a move isn't allowed
// (for example, Scheduled is set by calls). A reason is required for Rejected
// and Withdrawn, and not allowed for other stages.
export const moveStageBody = z
  .object({
    stage: z.enum(Object.values(PIPELINE_STAGES)),
    reason: z.string().trim().min(1).optional(),
  })
  .superRefine(({ stage, reason }, ctx) => {
    const final = FINAL_STAGES.includes(stage);
    if (final && reason === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: `A reason is required for ${stage}`,
      });
    }
    if (!final && reason !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: `A reason is only allowed for Rejected or Withdrawn`,
      });
    }
  });

// Call times are UTC timestamps (ISO 8601 with Z): the frontend shows them in
// the user's time zone. The start must be in the future, and the planned
// length is 1 to 480 minutes (TASK-023).
export const bookCallBody = z.object({
  startsAt: z.iso
    .datetime()
    .transform((value) => new Date(value))
    .refine((date) => date.getTime() > Date.now(), { message: 'The start must be in the future' }),
  plannedMinutes: z.number().int().min(1).max(480),
});

// The real length of the call, 1 to 480 minutes (TASK-024).
export const completeCallBody = z.object({
  actualMinutes: z.number().int().min(1).max(480),
});
