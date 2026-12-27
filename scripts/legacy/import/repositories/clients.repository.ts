import { prisma } from '../../../../src/repositories/prisma.js';
import type { Db } from '../../../../src/types/db.types.js';
import type {
  ImportedContact,
  NewClientAccount,
} from '../../../../src/types/legacy-import.types.js';

// Creates a client account with its contacts. Returns its ID and contacts.
export async function createClientAccount(
  { contacts, ...account }: NewClientAccount,
  db: Db = prisma,
): Promise<{ id: string; contacts: ImportedContact[] }> {
  return db.clientAccount.create({
    data: { ...account, contacts: { create: contacts } },
    select: { id: true, contacts: { select: { id: true, name: true } } },
  });
}

// The contacts of an account that aren't deleted.
export function findContacts(accountId: string, db: Db = prisma): Promise<ImportedContact[]> {
  return db.contact.findMany({
    where: { accountId, deletedAt: null },
    select: { id: true, name: true },
    orderBy: { createdAt: 'asc' },
  });
}
