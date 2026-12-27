import { parseArgs } from 'node:util';
import { prisma } from '../../../../src/repositories/prisma.js';
import { ImportEntity } from '../../../../src/types/legacy-import.types.js';
import type { AnalyseOptions } from '../../../../src/types/legacy-import.types.js';
import { analyseRows } from '../services/analyse.service.js';

// Checks the values on each staged row, matches rows against each other and
// existing records, and writes their issues (PRD 06, TASK-032, TASK-033).
//
// npm run legacy:analyse                        all three entities
// npm run legacy:analyse -- --entity expert     one entity only
// npm run legacy:analyse -- --dry-run           prints the counts, saves nothing

const ENTITIES = Object.values(ImportEntity);

function readOptions(args: string[]): AnalyseOptions {
  const { values } = parseArgs({
    args,
    options: { entity: { type: 'string' }, 'dry-run': { type: 'boolean', default: false } },
  });
  if (values.entity !== undefined && !ENTITIES.includes(values.entity as ImportEntity)) {
    throw new Error(`--entity must be one of: ${ENTITIES.join(', ')}.`);
  }
  return { entity: values.entity as ImportEntity | undefined, dryRun: values['dry-run'] };
}

try {
  const options = readOptions(process.argv.slice(2));
  const summaries = await analyseRows(options);
  for (const { entity, rows, byStatus, byIssue, newPms } of summaries) {
    const statuses = Object.entries(byStatus).map(([status, count]) => `${status} ${count}`);
    console.log(`${entity}: ${rows} rows, ${statuses.join(', ') || 'none'}`);
    for (const [rule, count] of Object.entries(byIssue).sort(([a], [b]) => a.localeCompare(b))) {
      console.log(`  ${rule}: ${count}`);
    }
    if (newPms !== undefined) {
      // Shown before import runs, so someone can check them (TASK-033).
      console.log(`  New PM users import would create: ${newPms.length}`);
      for (const { name, email } of newPms) {
        console.log(`    ${name} <${email}>`);
      }
    }
  }
  if (options.dryRun) {
    console.log('Dry run: nothing was saved.');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
