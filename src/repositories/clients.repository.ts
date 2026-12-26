import type { Prisma } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type {
  ClientAccountView,
  ClientSeed,
  FindClientAccountsInput,
} from '../types/clients.types.js';
import { prisma } from './prisma.js';

const VIEW = {
  id: true,
  name: true,
  type: true,
  contacts: {
    where: { deletedAt: null },
    select: { id: true, name: true, email: true, phone: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  },
} as const satisfies Prisma.ClientAccountSelect;

// One page of non-deleted client accounts, by name A to Z, each with its
// non-deleted contacts, and the total. `q` matches the account name partially
// and in any case (ILIKE '%q%').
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

// True if the contact is a non-deleted contact of the account.
export async function isContactInAccount(
  accountId: string,
  contactId: string,
  db: Db = prisma,
): Promise<boolean> {
  return (
    (await db.contact.findFirst({
      where: { id: contactId, accountId, deletedAt: null },
      select: { id: true },
    })) !== null
  );
}

// Seeders only (TASK-020): writes the account with a fixed ID, so a re-run
// updates it instead of adding another.
export async function upsertClientAccountById(
  id: string,
  data: Pick<ClientSeed, 'name' | 'type'>,
  db: Db = prisma,
): Promise<void> {
  await db.clientAccount.upsert({ where: { id }, create: { id, ...data }, update: data });
}

// Seeders only (TASK-020): writes the contact with a fixed ID.
export async function upsertContactById(
  id: string,
  accountId: string,
  data: Omit<ClientSeed['contacts'][number], 'id'>,
  db: Db = prisma,
): Promise<void> {
  const row = { ...data, accountId };
  await db.contact.upsert({ where: { id }, create: { id, ...row }, update: row });
}
