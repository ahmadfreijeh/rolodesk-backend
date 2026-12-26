import { Prisma } from '@prisma/client';
import type {
  CallRecord,
  PipelineEntryRecord,
  ProjectRecord,
} from '../../src/types/projects.types.js';

// Records shaped like the projects, pipeline entries and calls repositories
// return them, for tests that mock those repositories.

export const PROJECT_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a001';
export const ENTRY_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a002';
export const EXPERT_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a003';
export const CALL_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a004';
const ACCOUNT_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a005';
const CONTACT_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a006';
export const RA_ID = 'd05ca123-bec7-472b-8d68-fae30d341206';

const CREATED = new Date('2026-12-01T09:00:00Z');

export function projectRecord(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: PROJECT_ID,
    accountId: ACCOUNT_ID,
    mainContactId: CONTACT_ID,
    ownerId: 'a1b2c3d4-0000-4000-8000-000000000001',
    brief: 'Market scan',
    callBudgetCredits: new Prisma.Decimal(10),
    status: 'Open',
    deletedAt: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    account: { id: ACCOUNT_ID, name: 'Acme', type: 'corporate' },
    mainContact: {
      id: CONTACT_ID,
      name: 'Jane',
      email: 'jane@acme.test',
      phone: '+100',
      timeZone: null,
    },
    owner: { id: 'a1b2c3d4-0000-4000-8000-000000000001', name: 'Seed PM' },
    restrictedCompanies: [],
    ...overrides,
  };
}

export function callRecord(overrides: Partial<CallRecord> = {}): CallRecord {
  return {
    id: CALL_ID,
    pipelineEntryId: ENTRY_ID,
    startsAt: new Date('2027-01-05T14:00:00Z'),
    plannedMinutes: 60,
    actualMinutes: null,
    billableMinutes: null,
    status: 'Scheduled',
    rateSnapshot: null,
    currencySnapshot: null,
    feeAmount: null,
    credits: null,
    expertPaid: false,
    clientCharged: false,
    bookedById: RA_ID,
    completedById: null,
    completedAt: null,
    overrideById: null,
    overrideReason: null,
    overrideAt: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    bookedBy: { id: RA_ID, name: 'Seed RA' },
    completedBy: null,
    ...overrides,
  };
}

export function entryRecord(overrides: Partial<PipelineEntryRecord> = {}): PipelineEntryRecord {
  return {
    id: ENTRY_ID,
    projectId: PROJECT_ID,
    expertId: EXPERT_ID,
    stage: 'Selected',
    reason: null,
    timeZoneSnapshot: null,
    createdById: RA_ID,
    updatedById: RA_ID,
    createdAt: CREATED,
    updatedAt: CREATED,
    expert: {
      id: EXPERT_ID,
      name: 'Expert One',
      timeZone: null,
      termsSignedAt: null,
      conflictCheckPassed: null,
    },
    call: null,
    ...overrides,
  };
}
