import type { Role, User } from '@prisma/client';

export interface UpsertUserInput {
  email: string;
  name: string;
  roleId: number;
  passwordHash: string;
}

export type UserWithRole = User & { role: Role };
