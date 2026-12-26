import { Router } from 'express';
import {
  deleteEmployment,
  getExpertById,
  getExperts,
  patchEmployment,
  patchExpert,
  postEmployment,
  postExpert,
  putCompliance,
} from '../controllers/experts.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import {
  createEmploymentBody,
  createExpertBody,
  employmentParams,
  expertParams,
  listExpertsQuery,
  recordComplianceBody,
  updateEmploymentBody,
  updateExpertBody,
} from '../schemas/experts.schema.js';
import { ROLES } from '../types/roles.types.js';

export const expertsRouter = Router();

const viewers = requireRole(ROLES.RA, ROLES.PM, ROLES.CO);
// Only RAs create and edit experts and their roles (PRD 01).
const editors = requireRole(ROLES.RA);

expertsRouter.get('/experts', requireAuth, viewers, validateQuery(listExpertsQuery), getExperts);
// No delete route for experts in this phase (PRD 03).
expertsRouter.post('/experts', requireAuth, editors, validateBody(createExpertBody), postExpert);
expertsRouter.get(
  '/experts/:id',
  requireAuth,
  viewers,
  validateParams(expertParams),
  getExpertById,
);
expertsRouter.patch(
  '/experts/:id',
  requireAuth,
  editors,
  validateParams(expertParams),
  validateBody(updateExpertBody),
  patchExpert,
);

// Only a CO records compliance (PRD 01).
expertsRouter.put(
  '/experts/:id/compliance',
  requireAuth,
  requireRole(ROLES.CO),
  validateParams(expertParams),
  validateBody(recordComplianceBody),
  putCompliance,
);

expertsRouter.post(
  '/experts/:id/employments',
  requireAuth,
  editors,
  validateParams(expertParams),
  validateBody(createEmploymentBody),
  postEmployment,
);
expertsRouter.patch(
  '/experts/:id/employments/:employmentId',
  requireAuth,
  editors,
  validateParams(employmentParams),
  validateBody(updateEmploymentBody),
  patchEmployment,
);
expertsRouter.delete(
  '/experts/:id/employments/:employmentId',
  requireAuth,
  editors,
  validateParams(employmentParams),
  deleteEmployment,
);
