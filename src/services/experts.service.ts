import { NotFound } from '../errors/index.js';
import { addDays, addOneYear, fromDateOnly, toDateOnly, todayUtc } from '../lib/dates.js';
import { findCurrentCompanyIds } from '../repositories/employments.repository.js';
import {
  clearExpiringSoon,
  findActiveExpert,
  findActiveExpertRate,
  findActiveExpertTimeZone,
  findExperts,
  findExpiryCandidates,
  isExpertActive,
  setExpertCompliance,
  setExpiringSoon,
} from '../repositories/experts.repository.js';
import type { Db } from '../types/db.types.js';
import {
  COMPLIANCE_STATUSES,
  EXPIRING_SOON_DAYS,
  EXPIRY_CHUNK_SIZE,
} from '../types/experts.types.js';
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
  ExpiryCandidate,
  ListExpertsQuery,
  RecordComplianceInput,
} from '../types/experts.types.js';
import type { Page } from '../types/paging.types.js';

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
    timeZone: expert.timeZone,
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
  const { id, name, country, timeZone, sectors, employments, compliance } = toExpertView(expert);
  return {
    id,
    name,
    country,
    timeZone,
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

// Null means the expert exists but their time zone isn't known.
export async function getExpertTimeZone(id: string, db?: Db): Promise<string | null> {
  const expert = await findActiveExpertTimeZone(id, db);
  if (!expert) {
    throw new NotFound('Expert not found');
  }
  return expert.timeZone;
}

// A deleted expert has no rate here, so their call can't be completed for now.
export async function getExpertRate(id: string, db?: Db): Promise<ExpertRate> {
  const rate = await findActiveExpertRate(id, db);
  if (!rate) {
    throw new NotFound('Expert not found');
  }
  return rate;
}

export function currentCompanyIds(expertId: string, db?: Db): Promise<number[]> {
  return findCurrentCompanyIds(expertId, db);
}

// Worked out on every read and never stored, so it can't go stale (PRD 03).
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

// Returns every flagged expert, including those who already had the badge.
export async function flagExpiringCompliance(now: Date = new Date()): Promise<ExpiringExpert[]> {
  const flagged: ExpiringExpert[] = [];
  let afterId: string | undefined;
  let chunk: ExpiryCandidate[];
  do {
    chunk = await findExpiryCandidates({ afterId, take: EXPIRY_CHUNK_SIZE });
    flagged.push(...(await flagChunk(chunk, now)));
    afterId = chunk.at(-1)?.id;
  } while (chunk.length === EXPIRY_CHUNK_SIZE);
  return flagged;
}

async function flagChunk(experts: ExpiryCandidate[], now: Date): Promise<ExpiringExpert[]> {
  const lastDay = addDays(todayUtc(now), EXPIRING_SOON_DAYS);
  const flagged: ExpiringExpert[] = [];
  const toClear: string[] = [];
  for (const expert of experts) {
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
