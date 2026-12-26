import { readFile } from 'node:fs/promises';
import { fromDateOnly, todayUtc } from '../../src/lib/dates.js';
import { findCompanyIdBySlug } from '../../src/repositories/companies.repository.js';
import { upsertEmploymentById } from '../../src/repositories/employments.repository.js';
import {
  upsertExpertById,
  upsertExpertSectorById,
} from '../../src/repositories/experts.repository.js';
import { inTransaction } from '../../src/repositories/prisma.js';
import { findSectorIdBySlug } from '../../src/repositories/sectors.repository.js';
import { findActiveUserByEmail } from '../../src/repositories/users.repository.js';
import type { ExpertSeed } from '../../src/types/experts.types.js';

const RECORDED_BY = 'co@rolodesk.local';
const DAY_MS = 24 * 60 * 60 * 1000;

// Upserts 10 demo experts with their sectors, roles and compliance (TASK-020).
// Every row has a fixed ID, so running it again adds nothing. Terms dates are
// counted back from today, so the compliance mix doesn't go stale. Needs the
// users, sectors and companies seeders first.
export async function seedExperts(): Promise<void> {
  const file = new URL('./data/experts.json', import.meta.url);
  const experts = JSON.parse(await readFile(file, 'utf8')) as ExpertSeed[];
  const recorder = await findActiveUserByEmail(RECORDED_BY);
  if (!recorder) {
    throw new Error(`User ${RECORDED_BY} is missing. Run the users seeder first.`);
  }
  const today = fromDateOnly(todayUtc());
  for (const { id, sectors, employments, compliance, ...profile } of experts) {
    const sectorIds = await Promise.all(
      sectors.map(async (link) => {
        const sectorId = await findSectorIdBySlug(link.sectorSlug);
        if (sectorId === null) {
          throw new Error(`Sector ${link.sectorSlug} is missing. Run the sectors seeder first.`);
        }
        return { linkId: link.id, sectorId };
      }),
    );
    const roles = await Promise.all(
      employments.map(async ({ companySlug, ...role }) => {
        const companyId = await findCompanyIdBySlug(companySlug);
        if (companyId === null) {
          throw new Error(`Company ${companySlug} is missing. Run the companies seeder first.`);
        }
        return { ...role, companyId };
      }),
    );
    await inTransaction(async (db) => {
      await upsertExpertById(
        id,
        {
          ...profile,
          termsSignedAt: compliance
            ? new Date(today.getTime() - compliance.termsSignedDaysAgo * DAY_MS)
            : null,
          conflictCheckPassed: compliance?.conflictCheckPassed ?? null,
          complianceRecordedById: compliance ? recorder.id : null,
          complianceRecordedAt: compliance ? new Date() : null,
        },
        db,
      );
      for (const { linkId, sectorId } of sectorIds) {
        await upsertExpertSectorById(linkId, id, sectorId, db);
      }
      for (const { id: roleId, companyId, jobTitle, startDate, endDate } of roles) {
        await upsertEmploymentById(
          roleId,
          id,
          {
            companyId,
            jobTitle,
            startDate: fromDateOnly(startDate),
            endDate: endDate ? fromDateOnly(endDate) : null,
          },
          db,
        );
      }
    });
  }
  console.log(`Experts: ${experts.length}`);
}
