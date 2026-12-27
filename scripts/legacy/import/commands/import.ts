import { parseArgs } from 'node:util';
import { prisma } from '../../../../src/repositories/prisma.js';
import { ImportEntity } from '../../../../src/types/legacy-import.types.js';
import type { ImportOptions } from '../../../../src/types/legacy-import.types.js';
import { importRows } from '../services/import.service.js';

// Saves clean and approved rows into the real tables (PRD 06, TASK-035).
//
// npm run legacy:import                          clean and approved rows
// npm run legacy:import -- --status approved     one status only
// npm run legacy:import -- --entity client       one entity only
// npm run legacy:import -- --dry-run             prints the counts, saves nothing

const ENTITIES = Object.values(ImportEntity);
const STATUSES = ['clean', 'approved'] as const;

function readOptions(args: string[]): ImportOptions {
  const { values } = parseArgs({
    args,
    options: {
      entity: { type: 'string' },
      status: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
    },
  });
  if (values.entity !== undefined && !ENTITIES.includes(values.entity as ImportEntity)) {
    throw new Error(`--entity must be one of: ${ENTITIES.join(', ')}.`);
  }
  if (
    values.status !== undefined &&
    !STATUSES.includes(values.status as (typeof STATUSES)[number])
  ) {
    throw new Error(`--status must be one of: ${STATUSES.join(', ')}.`);
  }
  return {
    entity: values.entity as ImportEntity | undefined,
    status: values.status as ImportOptions['status'],
    dryRun: values['dry-run'],
  };
}

try {
  const options = readOptions(process.argv.slice(2));
  const { entities, companies, aliases, users } = await importRows(options);
  for (const { entity, rows, imported, skipped, failed } of entities) {
    console.log(
      `${entity}: ${rows} rows, imported ${imported}, skipped ${skipped}, failed ${failed}`,
    );
  }
  console.log(`Created: companies ${companies}, aliases ${aliases}, PM users ${users}`);
  if (options.dryRun) {
    console.log('Dry run: nothing was saved.');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
