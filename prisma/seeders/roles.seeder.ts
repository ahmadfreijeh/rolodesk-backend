import { upsertRoleByName } from '../../src/repositories/roles.repository.js';

export const ROLE_NAMES = ['RA', 'PM', 'CO', 'Admin'] as const;

// Upserts the four fixed roles (PRD 01).
export async function seedRoles(): Promise<void> {
  for (const name of ROLE_NAMES) {
    await upsertRoleByName(name);
  }
  console.log(`Roles: ${ROLE_NAMES.join(', ')}`);
}
