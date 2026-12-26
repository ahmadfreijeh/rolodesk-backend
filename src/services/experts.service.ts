import { NotFound, ValidationError } from '../errors/index.js';
import { addDays, addOneYear, fromDateOnly, toDateOnly, todayUtc } from '../lib/dates.js';
import {
  createEmployment,
  findActiveEmployment,
  findCurrentCompanyIds,
  softDeleteEmployment,
  updateEmployment,
} from '../repositories/employments.repository.js';
import {
  addExpertSectors,
  clearExpiringSoon,
  createExpert,
  findActiveExpert,
  findActiveExpertRate,
  findActiveSectorIds,
  findExperts,
  findExpiryCandidates,
  isExpertActive,
  setExpertCompliance,
  setExpiringSoon,
  softDeleteExpertSectors,
  updateExpert,
} from '../repositories/experts.repository.js';
import { inTransaction } from '../repositories/prisma.js';
import type { Db } from '../types/db.types.js';
import { COMPLIANCE_STATUSES } from '../types/experts.types.js';
import type {
  ComplianceFields,
  ExpertRate,
  ComplianceRecord,
  ComplianceStatus,
  ComplianceView,
  CreateEmploymentInput,
  CreateExpertInput,
  EmploymentRecord,
  EmploymentView,
  ExpertListItem,
  ExpertRecord,
  ExpertView,
  ExpiringExpert,
  ListExpertsQuery,
  RecordComplianceInput,
  UpdateEmploymentInput,
  UpdateExpertInput,
} from '../types/experts.types.js';
import type { Page } from '../types/paging.types.js';
import { assertCompanyExists } from './companies.service.js';
import { assertSectorsExist } from './sectors.service.js';

const EXPIRING_SOON_DAYS = 30;

export function toEmploymentView(role: EmploymentRecord): EmploymentView {
  return {
    id: role.id,
    company: role.company,
    jobTitle: role.jobTitle,
    startDate: toDateOnly(role.startDate),
    endDate: role.endDate ? toDateOnly(role.endDate) : null,
    current: role.endDate === null,
  };
}

export function toExpertView(expert: ExpertRecord): ExpertView {
  return {
    id: expert.id,
    name: expert.name,
    email: expert.email,
    phone: expert.phone,
    country: expert.country,
    bio: expert.bio,
    hourlyRate: expert.hourlyRate.toNumber(),
    currency: expert.currency,
    sectors: expert.sectors.map((link) => link.sector),
    employments: expert.employments.map(toEmploymentView),
    compliance: complianceView(expert),
    createdAt: expert.createdAt,
    updatedAt: expert.updatedAt,
  };
}

export function toExpertListItem(expert: ExpertRecord): ExpertListItem {
  const { id, name, country, sectors, employments, compliance } = toExpertView(expert);
  return {
    id,
    name,
    country,
    sectors,
    currentRoles: employments.filter((role) => role.current),
    compliance,
  };
}

export async function listExperts({
  name,
  company,
  sector,
  page,
  pageSize,
}: ListExpertsQuery): Promise<Page<ExpertListItem>> {
  const { items, total } = await findExperts({
    name,
    company,
    sector,
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return { items: items.map(toExpertListItem), page, pageSize, total };
}

async function loadExpert(id: string, db?: Db): Promise<ExpertView> {
  const expert = await findActiveExpert(id, db);
  if (!expert) {
    throw new NotFound('Expert not found');
  }
  return toExpertView(expert);
}

export async function addExpert({ sectorIds, ...profile }: CreateExpertInput): Promise<ExpertView> {
  const ids = [...new Set(sectorIds)];
  return inTransaction(async (db) => {
    await assertSectorsExist(ids, db);
    const expert = await createExpert(profile, db);
    await addExpertSectors(expert.id, ids, db);
    return loadExpert(expert.id, db);
  });
}

export function getExpert(id: string): Promise<ExpertView> {
  return loadExpert(id);
}

// sectorIds, when sent, replaces the list: dropped links are soft deleted and
// new ones added, in one transaction with the profile change.
export async function editExpert(
  id: string,
  { sectorIds, ...profile }: UpdateExpertInput,
): Promise<ExpertView> {
  return inTransaction(async (db) => {
    if (!(await isExpertActive(id, db))) {
      throw new NotFound('Expert not found');
    }
    if (sectorIds) {
      const wanted = [...new Set(sectorIds)];
      await assertSectorsExist(wanted, db);
      const current = await findActiveSectorIds(id, db);
      await softDeleteExpertSectors(
        id,
        current.filter((sectorId) => !wanted.includes(sectorId)),
        db,
      );
      await addExpertSectors(
        id,
        wanted.filter((sectorId) => !current.includes(sectorId)),
        db,
      );
    }
    await updateExpert(id, profile, db);
    return loadExpert(id, db);
  });
}

// Other modules call this to check an expert ID before using it.
export async function assertExpertActive(id: string, db?: Db): Promise<void> {
  if (!(await isExpertActive(id, db))) {
    throw new NotFound('Expert not found');
  }
}

// The expert's current rate, which a completed call snapshots (TASK-024). A
// deleted expert's call can't be completed for now.
export async function getExpertRate(id: string, db?: Db): Promise<ExpertRate> {
  const rate = await findActiveExpertRate(id, db);
  if (!rate) {
    throw new NotFound('Expert not found');
  }
  return rate;
}

// The companies the expert works at now (roles with no end date). The
// restricted company check on the pipeline reads this.
export function currentCompanyIds(expertId: string, db?: Db): Promise<number[]> {
  return findCurrentCompanyIds(expertId, db);
}

async function loadEmployment(id: string, expertId: string): Promise<EmploymentRecord> {
  const role = await findActiveEmployment(id, expertId);
  if (!role) {
    throw new NotFound('Role not found');
  }
  return role;
}

export async function addEmployment(
  expertId: string,
  { companyId, jobTitle, startDate, endDate }: CreateEmploymentInput,
): Promise<EmploymentView> {
  await assertExpertActive(expertId);
  await assertCompanyExists(companyId);
  const role = await createEmployment(expertId, {
    companyId,
    jobTitle,
    startDate: fromDateOnly(startDate),
    endDate: endDate ? fromDateOnly(endDate) : null,
  });
  return toEmploymentView(role);
}

export async function editEmployment(
  expertId: string,
  employmentId: string,
  { companyId, jobTitle, startDate, endDate }: UpdateEmploymentInput,
): Promise<EmploymentView> {
  await assertExpertActive(expertId);
  const role = await loadEmployment(employmentId, expertId);
  if (companyId !== undefined) {
    await assertCompanyExists(companyId);
  }
  // Zod checks the dates when both are sent. When only one is, check it
  // against the stored one.
  const start = startDate ?? toDateOnly(role.startDate);
  const stored = role.endDate ? toDateOnly(role.endDate) : null;
  const end = endDate === undefined ? stored : endDate;
  if (end !== null && end < start) {
    throw new ValidationError([
      { path: 'endDate', message: 'endDate must be on or after startDate' },
    ]);
  }
  const updated = await updateEmployment(employmentId, {
    companyId,
    jobTitle,
    startDate: startDate === undefined ? undefined : fromDateOnly(startDate),
    endDate: endDate === undefined || endDate === null ? endDate : fromDateOnly(endDate),
  });
  return toEmploymentView(updated);
}

export async function removeEmployment(expertId: string, employmentId: string): Promise<void> {
  await assertExpertActive(expertId);
  await loadEmployment(employmentId, expertId);
  await softDeleteEmployment(employmentId);
}

// Compliance is complete when the conflict check passed and today (UTC) is
// before the anniversary of the terms date (PRD 03). Never stored, so it can't
// go stale. TASK-022 reuses it for the Proposed rule.
export function complianceStatus(
  { termsSignedAt, conflictCheckPassed }: ComplianceFields,
  now: Date = new Date(),
): ComplianceStatus {
  if (conflictCheckPassed !== true || termsSignedAt === null) {
    return COMPLIANCE_STATUSES.notComplete;
  }
  return todayUtc(now) < addOneYear(toDateOnly(termsSignedAt))
    ? COMPLIANCE_STATUSES.complete
    : COMPLIANCE_STATUSES.notComplete;
}

export function complianceView(fields: ComplianceRecord, now: Date = new Date()): ComplianceView {
  return {
    termsSignedAt: fields.termsSignedAt ? toDateOnly(fields.termsSignedAt) : null,
    conflictCheckPassed: fields.conflictCheckPassed,
    status: complianceStatus(fields, now),
    expiringSoon: fields.expiringSoon,
  };
}

// Only a CO calls this, and recording is the approval (PRD 01). The same write
// clears expiring_soon so the badge goes away at once (database.md, Experts).
// Returns the expert, so the new status shows straight away.
export async function recordCompliance(
  expertId: string,
  { termsSignedAt, conflictCheckPassed }: RecordComplianceInput,
  recordedById: string,
): Promise<ExpertView> {
  if (!(await isExpertActive(expertId))) {
    throw new NotFound('Expert not found');
  }
  await setExpertCompliance(expertId, {
    termsSignedAt: fromDateOnly(termsSignedAt),
    conflictCheckPassed,
    complianceRecordedById: recordedById,
    complianceRecordedAt: new Date(),
  });
  return loadExpert(expertId);
}

// The daily job calls this (PRD 05). Flags every expert whose compliance is
// complete today and expires within 30 days, and clears the badge from everyone
// else. Returns all flagged experts, including those who already had the badge.
export async function flagExpiringCompliance(now: Date = new Date()): Promise<ExpiringExpert[]> {
  const lastDay = addDays(todayUtc(now), EXPIRING_SOON_DAYS);
  const flagged: ExpiringExpert[] = [];
  const toClear: string[] = [];
  for (const expert of await findExpiryCandidates()) {
    const expiresOn = expert.termsSignedAt && addOneYear(toDateOnly(expert.termsSignedAt));
    if (
      expiresOn &&
      expiresOn <= lastDay &&
      complianceStatus(expert, now) === COMPLIANCE_STATUSES.complete
    ) {
      if (expert.expiringSoon || (await setExpiringSoon(expert))) {
        flagged.push({ expertId: expert.id, expiresOn });
      }
    } else if (expert.expiringSoon) {
      toClear.push(expert.id);
    }
  }
  await clearExpiringSoon(toClear);
  return flagged;
}
