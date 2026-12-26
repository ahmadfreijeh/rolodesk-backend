import type { Request, Response } from 'express';
import { getExpert, listExperts, recordCompliance } from '../services/experts.service.js';
import type {
  ExpertParams,
  ListExpertsQuery,
  RecordComplianceInput,
} from '../types/experts.types.js';

export async function getExperts(req: Request, res: Response): Promise<void> {
  const page = await listExperts(req.query as unknown as ListExpertsQuery);
  res.status(200).json(page);
}

export async function getExpertById(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ExpertParams;
  res.status(200).json(await getExpert(id));
}

// requireAuth runs first, so req.user is always set here.
export async function putCompliance(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ExpertParams;
  res.status(200).json(await recordCompliance(id, req.body as RecordComplianceInput, req.user!.id));
}
