import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import type {
  createEmploymentBody,
  createExpertBody,
  employmentParams,
  expertParams,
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
  createdAt: Date;
  updatedAt: Date;
}

// What the experts repository reads: the expert with its non-deleted sector
// links and roles.
export type ExpertRecord = Prisma.ExpertGetPayload<{
  include: {
    sectors: {
      include: { sector: { select: { id: true; name: true; slug: true } } };
    };
    employments: {
      include: { company: { select: { id: true; name: true; slug: true } } };
    };
  };
}>;

export type EmploymentRecord = Prisma.EmploymentGetPayload<{
  include: { company: { select: { id: true; name: true; slug: true } } };
}>;
