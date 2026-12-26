import { readFile } from 'node:fs/promises';
import {
  upsertClientAccountById,
  upsertContactById,
} from '../../src/repositories/clients.repository.js';
import { inTransaction } from '../../src/repositories/prisma.js';
import type { ClientSeed } from '../../src/types/clients.types.js';

// Upserts 10 demo client accounts with their contacts (TASK-020). Every row has
// a fixed ID, so running it again adds nothing.
export async function seedClients(): Promise<void> {
  const file = new URL('./data/clients.json', import.meta.url);
  const clients = JSON.parse(await readFile(file, 'utf8')) as ClientSeed[];
  for (const { id, name, type, contacts } of clients) {
    await inTransaction(async (db) => {
      await upsertClientAccountById(id, { name, type }, db);
      for (const { id: contactId, ...contact } of contacts) {
        await upsertContactById(contactId, id, contact, db);
      }
    });
  }
  console.log(`Clients: ${clients.length}`);
}
