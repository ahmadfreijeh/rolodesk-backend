import { findCompanies } from '../repositories/companies.repository.js';
import type { CompanyView, ListCompaniesQuery } from '../types/companies.types.js';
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
