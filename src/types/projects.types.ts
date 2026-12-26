import type { ClientAccountType, Prisma } from '@prisma/client';
import type { z } from 'zod';
import type {
  addPipelineEntryBody,
  listProjectsQuery,
  moveStageBody,
  pipelineEntryParams,
  projectParams,
} from '../schemas/projects.schema.js';
import type { ContactView } from './clients.types.js';
import type { CompanyView } from './companies.types.js';
import type { ComplianceStatus } from './experts.types.js';

// A project is Open or Closed. A closed project is read-only until its owner
// reopens it (PRD 03).
export const PROJECT_STATUSES = {
  open: 'Open',
  closed: 'Closed',
} as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[keyof typeof PROJECT_STATUSES];

export type ProjectParams = z.infer<typeof projectParams>;
export type ListProjectsQuery = z.infer<typeof listProjectsQuery>;
export type AddPipelineEntryInput = z.infer<typeof addPipelineEntryBody>;
export type PipelineEntryParams = z.infer<typeof pipelineEntryParams>;
export type MoveStageInput = z.infer<typeof moveStageBody>;

export interface FindProjectsInput {
  status?: ProjectStatus;
  skip: number;
  take: number;
}

// What the projects repository reads: the project with its account, main
// contact, owner and non-deleted restricted companies.
export type ProjectRecord = Prisma.ProjectGetPayload<{
  include: {
    account: { select: { id: true; name: true; type: true } };
    mainContact: { select: { id: true; name: true; email: true; phone: true } };
    owner: { select: { id: true; name: true } };
    restrictedCompanies: {
      include: { company: { select: { id: true; name: true; slug: true } } };
    };
  };
}>;

// A project as GET /projects returns it. The details
// (GET /projects/:id) add the pipeline: see ProjectDetailsView.
export interface ProjectView {
  id: string;
  account: { id: string; name: string; type: ClientAccountType };
  mainContact: ContactView;
  owner: { id: string; name: string };
  brief: string;
  callBudgetCredits: number;
  status: ProjectStatus;
  restrictedCompanies: CompanyView[];
  createdAt: Date;
  updatedAt: Date;
}

// Pipeline (TASK-021): the stages an expert moves through on a project (PRD 02).
export const PIPELINE_STAGES = {
  sourced: 'Sourced',
  screened: 'Screened',
  proposed: 'Proposed',
  selected: 'Selected',
  scheduled: 'Scheduled',
  completed: 'Completed',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
} as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[keyof typeof PIPELINE_STAGES];

// The stages an RA moves an expert through by hand, in order. Scheduled and
// Completed are set by calls (PRD 04).
export const MANUAL_STAGE_ORDER: readonly PipelineStage[] = [
  PIPELINE_STAGES.sourced,
  PIPELINE_STAGES.screened,
  PIPELINE_STAGES.proposed,
  PIPELINE_STAGES.selected,
];

// The end stages: reachable from any other stage, with a reason, and final.
export const FINAL_STAGES: readonly PipelineStage[] = [
  PIPELINE_STAGES.rejected,
  PIPELINE_STAGES.withdrawn,
];

// The columns a new pipeline entry is written with.
export interface PipelineEntryData {
  projectId: string;
  expertId: string;
  stage: PipelineStage;
  createdById: string;
  updatedById: string;
}

// The columns a stage move writes. reason is set for Rejected and Withdrawn,
// null otherwise.
export interface PipelineEntryStageData {
  stage: PipelineStage;
  reason: string | null;
  updatedById: string;
}

// What the pipeline entries repository reads: the entry with the expert's name
// and the two fields compliance is worked out from.
export type PipelineEntryRecord = Prisma.PipelineEntryGetPayload<{
  include: {
    expert: {
      select: { id: true; name: true; termsSignedAt: true; conflictCheckPassed: true };
    };
  };
}>;

// One entry on a project's pipeline. movedAt is when it last changed stage. The
// history (from the logs table) is left out until TASK-018 is built.
export interface PipelineEntryView {
  id: string;
  expert: { id: string; name: string; complianceStatus: ComplianceStatus };
  stage: PipelineStage;
  reason: string | null;
  movedAt: Date;
}

// A project as GET /projects/:id returns it: the project and its pipeline.
export interface ProjectDetailsView extends ProjectView {
  pipeline: PipelineEntryView[];
}

// One project in prisma/seeders/data/projects.json (TASK-020). The project and
// each restricted company link have a fixed ID so a re-run upserts them.
export interface ProjectSeed {
  id: string;
  accountId: string;
  mainContactId: string;
  ownerEmail: string;
  brief: string;
  callBudgetCredits: number;
  status: ProjectStatus;
  restrictedCompanies: { id: string; companySlug: string }[];
}

// The columns the projects seeder writes.
export interface ProjectSeedData {
  accountId: string;
  mainContactId: string;
  ownerId: string;
  brief: string;
  callBudgetCredits: number;
  status: ProjectStatus;
}
