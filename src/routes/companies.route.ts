import { Router } from 'express';
import { getCompanies, postCompany } from '../controllers/companies.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { addCompanyBody, listCompaniesQuery } from '../schemas/companies.schema.js';
import { ROLES } from '../types/roles.types.js';

export const companiesRouter = Router();

companiesRouter.get(
  '/companies',
  requireAuth,
  requireRole(ROLES.RA, ROLES.PM, ROLES.CO),
  validateQuery(listCompaniesQuery),
  getCompanies,
);
// Only RAs add companies (PRD 01). Add only: companies can't be edited or removed in version 1 (PRD 03).
companiesRouter.post(
  '/companies',
  requireAuth,
  requireRole(ROLES.RA),
  validateBody(addCompanyBody),
  postCompany,
);
