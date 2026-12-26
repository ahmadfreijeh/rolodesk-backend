import { ROLE_NAMES } from '../../src/types/roles.types.js';
import { upsertRoleByName } from '../../src/repositories/roles.repository.js';

// Upserts the four fixed roles (PRD 01).
export async function seedRoles(): Promise<void> {
  for (const name of ROLE_NAMES) {
    await upsertRoleByName(name);
  }
  console.log(`Roles: ${ROLE_NAMES.join(', ')}`);
}
