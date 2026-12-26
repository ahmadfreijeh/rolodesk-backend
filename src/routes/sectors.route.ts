import { Router } from 'express';
import { getSectors } from '../controllers/sectors.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/require-role.js';
import { ROLES } from '../types/roles.types.js';

export const sectorsRouter = Router();

sectorsRouter.get('/sectors', requireAuth, requireRole(ROLES.RA, ROLES.PM, ROLES.CO), getSectors);
