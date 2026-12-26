import type { Request, Response } from 'express';
import { listClients } from '../services/clients.service.js';
import type { ListClientsQuery } from '../types/clients.types.js';

export async function getClients(req: Request, res: Response): Promise<void> {
  const page = await listClients(req.query as unknown as ListClientsQuery);
  res.status(200).json(page);
}
