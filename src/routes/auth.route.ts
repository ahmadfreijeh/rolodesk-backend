import { Router } from 'express';
import { postLogin } from '../controllers/auth.controller.js';
import { validateBody } from '../middleware/validate.js';
import { signInBody } from '../schemas/auth.schema.js';

export const authRouter = Router();

// No auth step: the user isn't signed in yet.
authRouter.post('/auth/login', validateBody(signInBody), postLogin);
