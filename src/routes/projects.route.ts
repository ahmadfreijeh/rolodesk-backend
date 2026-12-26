import { Router } from 'express';
import {
  getProjectById,
  getProjects,
  patchCallComplete,
  patchPipelineEntryStage,
  postCall,
  postPipelineEntry,
} from '../controllers/projects.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import {
  addPipelineEntryBody,
  bookCallBody,
  completeCallBody,
  listProjectsQuery,
  moveStageBody,
  pipelineEntryParams,
  projectParams,
} from '../schemas/projects.schema.js';
import { ROLES } from '../types/roles.types.js';

export const projectsRouter = Router();

// COs have no project access (PRD 01).
const viewers = requireRole(ROLES.RA, ROLES.PM);

// No create or delete route: projects come from the seeder for now (TASK-020).
projectsRouter.get(
  '/projects',
  requireAuth,
  viewers,
  validateQuery(listProjectsQuery),
  getProjects,
);
projectsRouter.get(
  '/projects/:id',
  requireAuth,
  viewers,
  validateParams(projectParams),
  getProjectById,
);
// Only RAs move experts through the pipeline (PRD 02). New entries start at
// Sourced.
projectsRouter.post(
  '/projects/:id/pipeline-entries',
  requireAuth,
  requireRole(ROLES.RA),
  validateParams(projectParams),
  validateBody(addPipelineEntryBody),
  postPipelineEntry,
);
// Only RAs move experts, by hand up to Selected or out to Rejected or
// Withdrawn (PRD 02).
projectsRouter.patch(
  '/projects/:id/pipeline-entries/:entryId/stage',
  requireAuth,
  requireRole(ROLES.RA),
  validateParams(pipelineEntryParams),
  validateBody(moveStageBody),
  patchPipelineEntryStage,
);
// Only RAs book calls (PRD 04). Booking moves the expert to Scheduled.
projectsRouter.post(
  '/projects/:id/pipeline-entries/:entryId/call',
  requireAuth,
  requireRole(ROLES.RA),
  validateParams(pipelineEntryParams),
  validateBody(bookCallBody),
  postCall,
);
// Only RAs complete calls (PRD 04). Completing moves the expert to Completed.
projectsRouter.patch(
  '/projects/:id/pipeline-entries/:entryId/call/complete',
  requireAuth,
  requireRole(ROLES.RA),
  validateParams(pipelineEntryParams),
  validateBody(completeCallBody),
  patchCallComplete,
);
