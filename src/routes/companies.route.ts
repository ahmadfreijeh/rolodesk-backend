import { Router } from 'express';
import { getCompanies } from '../controllers/companies.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateQuery } from '../middleware/validate.js';
import { listCompaniesQuery } from '../schemas/companies.schema.js';
import { ROLES } from '../types/roles.types.js';

export const companiesRouter = Router();

companiesRouter.get(
  '/companies',
  requireAuth,
  requireRole(ROLES.RA, ROLES.PM, ROLES.CO),
  validateQuery(listCompaniesQuery),
  getCompanies,
);
