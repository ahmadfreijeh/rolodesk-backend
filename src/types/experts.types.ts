import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import type {
  createEmploymentBody,
  createExpertBody,
  employmentParams,
  expertParams,
  listExpertsQuery,
  recordComplianceBody,
  updateEmploymentBody,
  updateExpertBody,
} from '../schemas/experts.schema.js';
import type { CompanyView } from './companies.types.js';
import type { SectorView } from './sectors.types.js';

export type ExpertParams = z.infer<typeof expertParams>;
export type EmploymentParams = z.infer<typeof employmentParams>;
export type CreateExpertInput = z.infer<typeof createExpertBody>;
export type UpdateExpertInput = z.infer<typeof updateExpertBody>;
export type CreateEmploymentInput = z.infer<typeof createEmploymentBody>;
export type UpdateEmploymentInput = z.infer<typeof updateEmploymentBody>;

// The profile columns RAs and PMs can write.
export interface ExpertProfileData {
  name?: string;
  email?: string;
  phone?: string;
  country?: string;
  bio?: string;
  hourlyRate?: number;
  currency?: string;
}

export interface EmploymentData {
  companyId?: number;
  jobTitle?: string;
  startDate?: Date;
  endDate?: Date | null;
}

// A role as the API returns it. Dates are 'YYYY-MM-DD'.
export interface EmploymentView {
  id: string;
  company: CompanyView;
  jobTitle: string;
  startDate: string;
  endDate: string | null;
  current: boolean;
}

// An expert as GET /experts/:id returns it.
export interface ExpertView {
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  bio: string;
  hourlyRate: number;
  currency: string;
  sectors: SectorView[];
  employments: EmploymentView[];
  compliance: ComplianceView;
  createdAt: Date;
  updatedAt: Date;
}

// What the experts repository reads: the expert with its non-deleted sector
// links and roles.
export type ExpertRecord = Prisma.ExpertGetPayload<{
  include: {
    sectors: { include: { sector: { select: { id: true; name: true; slug: true } } } };
    employments: { include: { company: { select: { id: true; name: true; slug: true } } } };
  };
}>;

export type EmploymentRecord = Prisma.EmploymentGetPayload<{
  include: { company: { select: { id: true; name: true; slug: true } } };
}>;

export type ListExpertsQuery = z.infer<typeof listExpertsQuery>;

export interface FindExpertsInput {
  name?: string;
  company?: string;
  sector?: string;
  skip: number;
  take: number;
}

// One expert in GET /experts.
export interface ExpertListItem {
  id: string;
  name: string;
  country: string;
  sectors: SectorView[];
  currentRoles: EmploymentView[];
  compliance: ComplianceView;
}

// Compliance (TASK-015): stored on the expert (database.md, Experts).
export const COMPLIANCE_STATUSES = {
  complete: 'complete',
  notComplete: 'not_complete',
} as const;

export type ComplianceStatus = (typeof COMPLIANCE_STATUSES)[keyof typeof COMPLIANCE_STATUSES];

export type RecordComplianceInput = z.infer<typeof recordComplianceBody>;

// The two fields a CO records, as stored on the expert.
export interface ComplianceFields {
  termsSignedAt: Date | null;
  conflictCheckPassed: boolean | null;
}

// The compliance fields plus the badge the daily job sets (PRD 05).
export interface ComplianceRecord extends ComplianceFields {
  expiringSoon: boolean;
}

// What the daily job reads for each expert it checks (TASK-005).
export interface ExpiryCandidate extends ComplianceRecord {
  id: string;
}

// An expert the daily job flagged. expiresOn is 'YYYY-MM-DD', the first day
// their compliance is no longer complete.
export interface ExpiringExpert {
  expertId: string;
  expiresOn: string;
}

export interface ComplianceData {
  termsSignedAt: Date;
  conflictCheckPassed: boolean;
  complianceRecordedById: string;
  complianceRecordedAt: Date;
}

// Compliance as every expert read returns it. termsSignedAt is 'YYYY-MM-DD'.
export interface ComplianceView {
  termsSignedAt: string | null;
  conflictCheckPassed: boolean | null;
  status: ComplianceStatus;
  expiringSoon: boolean;
}

// One expert in prisma/seeders/data/experts.json (TASK-020). Every child row
// has a fixed ID so a re-run upserts it. termsSignedDaysAgo sets the terms date
// relative to today, so the demo compliance doesn't go stale. null compliance
// means nothing recorded.
export interface ExpertSeed {
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  bio: string;
  hourlyRate: number;
  currency: string;
  sectors: { id: string; sectorSlug: string }[];
  employments: {
    id: string;
    companySlug: string;
    jobTitle: string;
    startDate: string;
    endDate: string | null;
  }[];
  compliance: { termsSignedDaysAgo: number; conflictCheckPassed: boolean } | null;
}

// The columns the experts seeder writes: the profile and the compliance fields.
export interface ExpertSeedData extends Required<ExpertProfileData> {
  termsSignedAt: Date | null;
  conflictCheckPassed: boolean | null;
  complianceRecordedById: string | null;
  complianceRecordedAt: Date | null;
}

// The expert's rate as a completed call snapshots it (TASK-024).
export interface ExpertRate {
  hourlyRate: Prisma.Decimal;
  currency: string;
}
