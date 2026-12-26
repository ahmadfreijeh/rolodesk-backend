import { config } from '../src/config/index.js';
import { prisma } from '../src/repositories/prisma.js';
import { seedClients } from './seeders/clients.seeder.js';
import { seedCompanies } from './seeders/companies.seeder.js';
import { seedExperts } from './seeders/experts.seeder.js';
import { seedProjects } from './seeders/projects.seeder.js';
import { seedRoles } from './seeders/roles.seeder.js';
import { seedSectors } from './seeders/sectors.seeder.js';
import { seedUsers } from './seeders/users.seeder.js';

// Seeders by name, in the order they must run.
const SEEDERS: Record<string, () => Promise<void>> = {
  roles: seedRoles,
  users: seedUsers,
  sectors: seedSectors,
  companies: seedCompanies,
  experts: seedExperts,
  clients: seedClients,
  projects: seedProjects,
};
const ALL = Object.keys(SEEDERS);

// npm run seed                 runs all, in order
// npm run seed -- roles users  runs only the named ones, still in order
if (config.NODE_ENV === 'production') {
  console.error('Refusing to seed: NODE_ENV is production.');
  process.exit(1);
}

const asked = process.argv.slice(2);
const unknown = asked.filter((name) => !(name in SEEDERS));
if (unknown.length > 0) {
  console.error(`Unknown seeder: ${unknown.join(', ')}. Choose from: ${ALL.join(', ')}.`);
  process.exit(1);
}

const toRun = asked.length > 0 ? ALL.filter((name) => asked.includes(name)) : ALL;

try {
  for (const name of toRun) {
    console.log(`Seeding ${name}...`);
    await SEEDERS[name]();
  }
} finally {
  await prisma.$disconnect();
}
