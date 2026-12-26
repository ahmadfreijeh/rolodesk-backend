import { PrismaClient } from '@prisma/client';
import { config } from '../config/index.js';
import type { RunInTransaction } from '../types/db.types.js';

export const prisma = new PrismaClient({ datasourceUrl: config.DATABASE_URL });

export const inTransaction: RunInTransaction = (work) => prisma.$transaction((tx) => work(tx));
