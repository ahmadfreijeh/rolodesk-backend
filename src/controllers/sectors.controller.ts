import type { Request, Response } from 'express';
import { listSectors } from '../services/sectors.service.js';

export async function getSectors(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await listSectors());
}
