import type { NextFunction, Request, Response } from 'express';
import { Forbidden } from '../errors/index.js';
import type { RoleName } from '../types/roles.types.js';

// Lets the request through only if the user's role is in the list.
// Runs after requireAuth, so a request with no token still gets 401 first.
export function requireRole(...roles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const role = req.user?.role;
    if (!role || !(roles as string[]).includes(role)) {
      throw new Forbidden();
    }
    next();
  };
}
