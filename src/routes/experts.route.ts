import { Router } from 'express';
import { getExpertById, getExperts, putCompliance } from '../controllers/experts.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { expertParams, listExpertsQuery, recordComplianceBody } from '../schemas/experts.schema.js';
import { ROLES } from '../types/roles.types.js';

export const expertsRouter = Router();

const viewers = requireRole(ROLES.RA, ROLES.PM, ROLES.CO);

expertsRouter.get('/experts', requireAuth, viewers, validateQuery(listExpertsQuery), getExperts);
expertsRouter.get(
  '/experts/:id',
  requireAuth,
  viewers,
  validateParams(expertParams),
  getExpertById,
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
