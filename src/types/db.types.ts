import type { Prisma } from '@prisma/client';

// The Prisma client or a transaction client. Every repository method takes one,
// defaulting to the shared client (architecture.md, Repository).
export type Db = Prisma.TransactionClient;

// Runs work in one transaction, passing the transaction client to it.
export type RunInTransaction = <T>(work: (db: Db) => Promise<T>) => Promise<T>;
