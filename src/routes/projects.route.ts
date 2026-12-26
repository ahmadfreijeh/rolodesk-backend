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

const viewers = requireRole(ROLES.RA, ROLES.PM);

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
projectsRouter.post(
  '/projects/:id/pipeline-entries',
  requireAuth,
  requireRole(ROLES.RA),
  validateParams(projectParams),
  validateBody(addPipelineEntryBody),
  postPipelineEntry,
);
projectsRouter.patch(
  '/projects/:id/pipeline-entries/:entryId/stage',
  requireAuth,
  requireRole(ROLES.RA),
  validateParams(pipelineEntryParams),
  validateBody(moveStageBody),
  patchPipelineEntryStage,
);
projectsRouter.post(
  '/projects/:id/pipeline-entries/:entryId/call',
  requireAuth,
  requireRole(ROLES.RA),
  validateParams(pipelineEntryParams),
  validateBody(bookCallBody),
  postCall,
);
projectsRouter.patch(
  '/projects/:id/pipeline-entries/:entryId/call/complete',
  requireAuth,
  requireRole(ROLES.RA),
  validateParams(pipelineEntryParams),
  validateBody(completeCallBody),
  patchCallComplete,
);
