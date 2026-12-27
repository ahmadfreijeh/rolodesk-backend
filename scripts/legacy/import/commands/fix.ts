import { parseArgs } from 'node:util';
import { prisma } from '../../../../src/repositories/prisma.js';
import { ImportEntity } from '../../../../src/types/legacy-import.types.js';
import type { FixChoice, FixOptions } from '../../../../src/types/legacy-import.types.js';
import { fixRows } from '../services/fix.service.js';

// Applies the fixes analyse suggested into each row's cleaned record, merges
// accepted duplicates and approves rows with nothing left to fix (PRD 06,
// TASK-034).
//
// npm run legacy:fix                                    certain fixes only
// npm run legacy:fix -- --accept duplicate_email        a guess type on every row
// npm run legacy:fix -- --reject 105319:duplicate_name  a guess on one row
// npm run legacy:fix -- --entity expert                 one entity only
// npm run legacy:fix -- --dry-run                       prints the counts, saves nothing

const ENTITIES = Object.values(ImportEntity);

// "duplicate_email,105319:duplicate_name" → one choice per value.
function readChoices(flag: string, text: string | undefined): FixChoice[] {
  if (text === undefined) {
    return [];
  }
  return text.split(',').map((item) => {
    const value = item.trim();
    const at = value.lastIndexOf(':');
    const [legacyId, type] = at === -1 ? [null, value] : [value.slice(0, at), value.slice(at + 1)];
    if (type === '' || legacyId === '') {
      throw new Error(`${flag}: "${item}" must be an issue type or <old CRM ID>:<type>.`);
    }
    return { legacyId, type };
  });
}

function readOptions(args: string[]): FixOptions {
  const { values } = parseArgs({
    args,
    options: {
      entity: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      accept: { type: 'string' },
      reject: { type: 'string' },
    },
  });
  if (values.entity !== undefined && !ENTITIES.includes(values.entity as ImportEntity)) {
    throw new Error(`--entity must be one of: ${ENTITIES.join(', ')}.`);
  }
  return {
    entity: values.entity as ImportEntity | undefined,
    dryRun: values['dry-run'],
    accept: readChoices('--accept', values.accept),
    reject: readChoices('--reject', values.reject),
  };
}

function printCounts(label: string, counts: Record<string, number>): void {
  const entries = Object.entries(counts).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) {
    return;
  }
  console.log(`  ${label}:`);
  for (const [type, total] of entries) {
    console.log(`    ${type}: ${total}`);
  }
}

try {
  const options = readOptions(process.argv.slice(2));
  const summaries = await fixRows(options);
  for (const { entity, rows, byStatus, applied, rejected, merged } of summaries) {
    const statuses = Object.entries(byStatus).map(([status, total]) => `${status} ${total}`);
    console.log(`${entity}: ${rows} rows, ${statuses.join(', ') || 'none'}`);
    printCounts('Applied', applied);
    printCounts('Rejected', rejected);
    printCounts('Merged', merged);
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
