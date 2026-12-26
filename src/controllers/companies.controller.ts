import type { Request, Response } from 'express';
import { listCompanies } from '../services/companies.service.js';
import type { ListCompaniesQuery } from '../types/companies.types.js';

export async function getCompanies(req: Request, res: Response): Promise<void> {
  const page = await listCompanies(req.query as unknown as ListCompaniesQuery);
  res.status(200).json(page);
}
