import { readFile } from 'node:fs/promises';
import { isContactInAccount } from '../../src/repositories/clients.repository.js';
import { findCompanyIdBySlug } from '../../src/repositories/companies.repository.js';
import { inTransaction } from '../../src/repositories/prisma.js';
import {
  upsertProjectById,
  upsertRestrictedCompanyById,
} from '../../src/repositories/projects.repository.js';
import { findActiveUserByEmail } from '../../src/repositories/users.repository.js';
import type { ProjectSeed } from '../../src/types/projects.types.js';

// Upserts 10 demo projects with their restricted companies (TASK-020). Every
// row has a fixed ID, so running it again adds nothing. Needs the users,
// companies and clients seeders first. No pipeline entries: those are added
// through the API.
export async function seedProjects(): Promise<void> {
  const file = new URL('./data/projects.json', import.meta.url);
  const projects = JSON.parse(await readFile(file, 'utf8')) as ProjectSeed[];
  for (const { id, ownerEmail, restrictedCompanies, ...project } of projects) {
    const owner = await findActiveUserByEmail(ownerEmail);
    if (!owner) {
      throw new Error(`User ${ownerEmail} is missing. Run the users seeder first.`);
    }
    if (!(await isContactInAccount(project.accountId, project.mainContactId))) {
      throw new Error(
        `Client ${project.accountId} or its contact ${project.mainContactId} is missing. Run the clients seeder first.`,
      );
    }
    const links = await Promise.all(
      restrictedCompanies.map(async (link) => {
        const companyId = await findCompanyIdBySlug(link.companySlug);
        if (companyId === null) {
          throw new Error(
            `Company ${link.companySlug} is missing. Run the companies seeder first.`,
          );
        }
        return { linkId: link.id, companyId };
      }),
    );
    await inTransaction(async (db) => {
      await upsertProjectById(id, { ...project, ownerId: owner.id }, db);
      for (const { linkId, companyId } of links) {
        await upsertRestrictedCompanyById(linkId, id, companyId, db);
      }
    });
  }
  console.log(`Projects: ${projects.length}`);
}
