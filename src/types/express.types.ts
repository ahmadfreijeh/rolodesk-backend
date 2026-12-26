import type { AuthUser } from './auth.types.js';

// The auth step puts the current user and role on the request (TASK-009).
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
