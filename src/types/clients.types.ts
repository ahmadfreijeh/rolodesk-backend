import type { ClientAccount, Contact } from '@prisma/client';
import type { z } from 'zod';
import type { listClientsQuery } from '../schemas/clients.schema.js';

// A contact as the API returns it, inside its account.
export type ContactView = Pick<Contact, 'id' | 'name' | 'email' | 'phone' | 'timeZone'>;

// A client account as the API returns it, with its non-deleted contacts.
export type ClientAccountView = Pick<ClientAccount, 'id' | 'name' | 'type'> & {
  contacts: ContactView[];
};

export type ListClientsQuery = z.infer<typeof listClientsQuery>;

export interface FindClientAccountsInput {
  q?: string;
  skip: number;
  take: number;
}
