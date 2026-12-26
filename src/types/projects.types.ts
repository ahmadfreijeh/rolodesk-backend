import type { ClientAccountType, Prisma } from '@prisma/client';
import type { z } from 'zod';
import type {
  addPipelineEntryBody,
  bookCallBody,
  completeCallBody,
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
export type BookCallInput = z.infer<typeof bookCallBody>;
export type CompleteCallInput = z.infer<typeof completeCallBody>;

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
  // Credits of Completed calls plus planned credits of Scheduled calls
  // (TASK-026). overBudget is creditsUsed > callBudgetCredits.
  creditsUsed: number;
  overBudget: boolean;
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

// Calls (TASK-023): the statuses a call can have (PRD 04). The Prisma value
// PendingOverride is stored as 'Pending override'. It comes with the budget
// override, which isn't built yet.
export const CALL_STATUSES = {
  pendingOverride: 'PendingOverride',
  scheduled: 'Scheduled',
  completed: 'Completed',
  void: 'Void',
} as const;

export type CallStatus = (typeof CALL_STATUSES)[keyof typeof CALL_STATUSES];

// The columns a booking writes.
export interface CallBookingData {
  pipelineEntryId: string;
  startsAt: Date;
  plannedMinutes: number;
  status: CallStatus;
  bookedById: string;
}

// The columns completing a call writes (TASK-024). The call is final after it.
export interface CallCompletionData {
  status: CallStatus;
  actualMinutes: number;
  billableMinutes: number;
  rateSnapshot: Prisma.Decimal;
  currencySnapshot: string;
  feeAmount: Prisma.Decimal;
  credits: number;
  completedById: string;
  completedAt: Date;
}

// What the calls repository reads: the call with who booked and completed it.
export type CallRecord = Prisma.CallGetPayload<{
  include: {
    bookedBy: { select: { id: true; name: true } };
    completedBy: { select: { id: true; name: true } };
  };
}>;

// A call as the API returns it. The amounts and completedBy are null until
// the call is completed (TASK-024). Times are UTC.
export interface CallView {
  id: string;
  status: CallStatus;
  startsAt: Date;
  plannedMinutes: number;
  actualMinutes: number | null;
  billableMinutes: number | null;
  credits: number | null;
  fee: { amount: number; currency: string } | null;
  bookedBy: { id: string; name: string };
  completedBy: { id: string; name: string } | null;
  completedAt: Date | null;
}

// What the pipeline entries repository reads: the entry with the expert's name,
// the two fields compliance is worked out from, and its call.
export type PipelineEntryRecord = Prisma.PipelineEntryGetPayload<{
  include: {
    expert: {
      select: { id: true; name: true; termsSignedAt: true; conflictCheckPassed: true };
    };
    call: {
      include: {
        bookedBy: { select: { id: true; name: true } };
        completedBy: { select: { id: true; name: true } };
      };
    };
  };
}>;

// One entry on a project's pipeline. movedAt is when it last changed stage.
// call is null until a call is booked. The history (from the logs table) is
// left out until TASK-018 is built.
export interface PipelineEntryView {
  id: string;
  expert: { id: string; name: string; complianceStatus: ComplianceStatus };
  stage: PipelineStage;
  reason: string | null;
  movedAt: Date;
  call: CallView | null;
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
