import { Router } from 'express';
import { getMe, postLogin } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { signInBody } from '../schemas/auth.schema.js';

export const authRouter = Router();

authRouter.post('/auth/login', validateBody(signInBody), postLogin);
authRouter.get('/auth/me', requireAuth, getMe);
