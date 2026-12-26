import { Router } from 'express';
import { getClients } from '../controllers/clients.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateQuery } from '../middleware/validate.js';
import { listClientsQuery } from '../schemas/clients.schema.js';
import { ROLES } from '../types/roles.types.js';

export const clientsRouter = Router();

clientsRouter.get(
  '/clients',
  requireAuth,
  requireRole(ROLES.RA, ROLES.PM),
  validateQuery(listClientsQuery),
  getClients,
);
