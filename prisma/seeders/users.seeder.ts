import { hash } from '../../src/lib/password.js';
import { findRoleByName } from '../../src/repositories/roles.repository.js';
import { upsertUserByEmail } from '../../src/repositories/users.repository.js';
import { ROLES } from '../../src/types/roles.types.js';
import type { SeededAccount } from '../../src/types/seed.types.js';

const ACCOUNTS = [
  { role: ROLES.RA, email: 'ra@rolodesk.local', name: 'Seed RA', password: 'rolodesk-ra' },
  { role: ROLES.PM, email: 'pm@rolodesk.local', name: 'Seed PM', password: 'rolodesk-pm' },
  { role: ROLES.CO, email: 'co@rolodesk.local', name: 'Seed CO', password: 'rolodesk-co' },
  {
    role: ROLES.Admin,
    email: 'admin@rolodesk.local',
    name: 'Seed Admin',
    password: 'rolodesk-admin',
  },
];

// Upserts one local account per role with a fixed local password (seeding refuses production),
// and prints the emails and passwords. Needs the roles seeder first.
export async function seedUsers(): Promise<void> {
  const printed: SeededAccount[] = [];
  for (const account of ACCOUNTS) {
    const role = await findRoleByName(account.role);
    if (!role) {
      throw new Error(`Role ${account.role} is missing. Run the roles seeder first.`);
    }
    const { password } = account;
    await upsertUserByEmail({
      email: account.email,
      name: account.name,
      roleId: role.id,
      passwordHash: await hash(password),
    });
    printed.push({ role: account.role, email: account.email, password });
  }
  console.table(printed);
}
