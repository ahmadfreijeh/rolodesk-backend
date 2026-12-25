import type { Request, Response } from 'express';
import { addCompany, listCompanies } from '../services/companies.service.js';
import type { AddCompanyInput, ListCompaniesQuery } from '../types/companies.types.js';

export async function getCompanies(req: Request, res: Response): Promise<void> {
  const page = await listCompanies(req.query as unknown as ListCompaniesQuery);
  res.status(200).json(page);
}

export async function postCompany(req: Request, res: Response): Promise<void> {
  const company = await addCompany(req.body as AddCompanyInput);
  res.status(201).json(company);
}
