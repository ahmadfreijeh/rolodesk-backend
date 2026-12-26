import { Conflict, RuleBroken } from '../errors/index.js';
import { uniqueSlug } from '../lib/slug.js';
import {
  companyExists,
  createCompany,
  findCompanies,
  isCompanySlugTaken,
} from '../repositories/companies.repository.js';
import type { AddCompanyInput, CompanyView, ListCompaniesQuery } from '../types/companies.types.js';
import type { Page } from '../types/paging.types.js';

export async function listCompanies({
  q,
  page,
  pageSize,
}: ListCompaniesQuery): Promise<Page<CompanyView>> {
  const { items, total } = await findCompanies({
    q,
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return { items, page, pageSize, total };
}

// Companies can only be added in version 1, never edited or removed (PRD 03).
// Two adds that race for the same slug: the second gets a 409 and retries.
export async function addCompany({ name }: AddCompanyInput): Promise<CompanyView> {
  const slug = await uniqueSlug(name, (candidate) => isCompanySlugTaken(candidate));
  const company = await createCompany({ name, slug });
  if (!company) {
    throw new Conflict('Another company was added with the same name at the same time. Try again.');
  }
  return company;
}

// Other modules call this to check a company ID before using it.
export async function assertCompanyExists(id: number): Promise<void> {
  if (!(await companyExists(id))) {
    throw new RuleBroken('The company is not on the list');
  }
}
