import type { Request, Response } from 'express';
import {
  addPipelineEntry,
  bookCall,
  completeCall,
  getProject,
  listProjects,
  moveStage,
} from '../services/projects.service.js';
import type {
  AddPipelineEntryInput,
  BookCallInput,
  CompleteCallInput,
  ListProjectsQuery,
  MoveStageInput,
  PipelineEntryParams,
  ProjectParams,
} from '../types/projects.types.js';

export async function getProjects(req: Request, res: Response): Promise<void> {
  const page = await listProjects(req.query as unknown as ListProjectsQuery);
  res.status(200).json(page);
}

export async function getProjectById(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ProjectParams;
  res.status(200).json(await getProject(id));
}

// requireAuth runs first, so req.user is always set here.
export async function postPipelineEntry(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ProjectParams;
  res.status(201).json(await addPipelineEntry(id, req.body as AddPipelineEntryInput, req.user!.id));
}

// requireAuth runs first, so req.user is always set here.
export async function patchPipelineEntryStage(req: Request, res: Response): Promise<void> {
  const { id, entryId } = req.params as PipelineEntryParams;
  res.status(200).json(await moveStage(id, entryId, req.body as MoveStageInput, req.user!.id));
}

// requireAuth runs first, so req.user is always set here.
export async function postCall(req: Request, res: Response): Promise<void> {
  const { id, entryId } = req.params as PipelineEntryParams;
  res.status(201).json(await bookCall(id, entryId, req.body as BookCallInput, req.user!.id));
}

// requireAuth runs first, so req.user is always set here.
export async function patchCallComplete(req: Request, res: Response): Promise<void> {
  const { id, entryId } = req.params as PipelineEntryParams;
  res
    .status(200)
    .json(await completeCall(id, entryId, req.body as CompleteCallInput, req.user!.id));
}
