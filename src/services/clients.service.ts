import { findClientAccounts } from '../repositories/clients.repository.js';
import type { ClientAccountView, ListClientsQuery } from '../types/clients.types.js';
import type { Page } from '../types/paging.types.js';

// Clients are read-only for now: they come from the seeder (TASK-020).
export async function listClients({
  q,
  page,
  pageSize,
}: ListClientsQuery): Promise<Page<ClientAccountView>> {
  const { items, total } = await findClientAccounts({
    q,
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return { items, page, pageSize, total };
}
