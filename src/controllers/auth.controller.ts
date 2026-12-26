import type { Request, Response } from 'express';
import { signIn } from '../services/auth.service.js';
import type { SignInInput } from '../types/auth.types.js';

export async function postLogin(req: Request, res: Response): Promise<void> {
  const result = await signIn(req.body as SignInInput);
  res.status(200).json(result);
}

// requireAuth runs first, so req.user is always set here.
export function getMe(req: Request, res: Response): void {
  res.status(200).json({ user: req.user });
}
