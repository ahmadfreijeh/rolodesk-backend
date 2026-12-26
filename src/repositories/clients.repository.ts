import type { Prisma } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { ClientAccountView, FindClientAccountsInput } from '../types/clients.types.js';
import { prisma } from './prisma.js';

const VIEW = {
  id: true,
  name: true,
  type: true,
  contacts: {
    where: { deletedAt: null },
    select: { id: true, name: true, email: true, phone: true, timeZone: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  },
} as const satisfies Prisma.ClientAccountSelect;

export async function findClientAccounts(
  { q, skip, take }: FindClientAccountsInput,
  db: Db = prisma,
): Promise<{ items: ClientAccountView[]; total: number }> {
  const where: Prisma.ClientAccountWhereInput = {
    deletedAt: null,
    ...(q && { name: { contains: q, mode: 'insensitive' } }),
  };
  const [items, total] = await Promise.all([
    db.clientAccount.findMany({
      where,
      select: VIEW,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip,
      take,
    }),
    db.clientAccount.count({ where }),
  ]);
  return { items, total };
}
