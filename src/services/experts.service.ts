import { NotFound } from '../errors/index.js';
import { addDays, addOneYear, fromDateOnly, toDateOnly, todayUtc } from '../lib/dates.js';
import { findCurrentCompanyIds } from '../repositories/employments.repository.js';
import {
  clearExpiringSoon,
  findActiveExpert,
  findActiveExpertRate,
  findExperts,
  findExpiryCandidates,
  isExpertActive,
  setExpertCompliance,
  setExpiringSoon,
} from '../repositories/experts.repository.js';
import type { Db } from '../types/db.types.js';
import { COMPLIANCE_STATUSES } from '../types/experts.types.js';
import type {
  ComplianceFields,
  ExpertRate,
  ComplianceRecord,
  ComplianceStatus,
  ComplianceView,
  EmploymentRecord,
  EmploymentView,
  ExpertListItem,
  ExpertRecord,
  ExpertView,
  ExpiringExpert,
  ListExpertsQuery,
  RecordComplianceInput,
} from '../types/experts.types.js';
import type { Page } from '../types/paging.types.js';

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

export function getExpert(id: string): Promise<ExpertView> {
  return loadExpert(id);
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
