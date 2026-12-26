import type { Request, Response } from 'express';
import {
  addEmployment,
  addExpert,
  editEmployment,
  editExpert,
  getExpert,
  listExperts,
  recordCompliance,
  removeEmployment,
} from '../services/experts.service.js';
import type {
  CreateEmploymentInput,
  CreateExpertInput,
  EmploymentParams,
  ExpertParams,
  ListExpertsQuery,
  RecordComplianceInput,
  UpdateEmploymentInput,
  UpdateExpertInput,
} from '../types/experts.types.js';

export async function getExperts(req: Request, res: Response): Promise<void> {
  const page = await listExperts(req.query as unknown as ListExpertsQuery);
  res.status(200).json(page);
}

export async function postExpert(req: Request, res: Response): Promise<void> {
  const expert = await addExpert(req.body as CreateExpertInput);
  res.status(201).json(expert);
}

export async function getExpertById(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ExpertParams;
  res.status(200).json(await getExpert(id));
}

export async function patchExpert(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ExpertParams;
  res.status(200).json(await editExpert(id, req.body as UpdateExpertInput));
}

export async function postEmployment(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ExpertParams;
  res.status(201).json(await addEmployment(id, req.body as CreateEmploymentInput));
}

export async function patchEmployment(req: Request, res: Response): Promise<void> {
  const { id, employmentId } = req.params as EmploymentParams;
  res.status(200).json(await editEmployment(id, employmentId, req.body as UpdateEmploymentInput));
}

export async function deleteEmployment(req: Request, res: Response): Promise<void> {
  const { id, employmentId } = req.params as EmploymentParams;
  await removeEmployment(id, employmentId);
  res.status(204).end();
}

// requireAuth runs first, so req.user is always set here.
export async function putCompliance(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ExpertParams;
  await recordCompliance(id, req.body as RecordComplianceInput, req.user!.id);
  res.status(200).json(await getExpert(id));
}
