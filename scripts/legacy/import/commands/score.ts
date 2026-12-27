import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { prisma } from '../../../../src/repositories/prisma.js';
import type { GroundTruth, ScoreRow } from '../../../../src/types/legacy-import.types.js';
import { scoreImport } from '../services/score.service.js';

// Compares the import with the generator's ground truth (PRD 06, TASK-035).
// Reads only the database; writes the report as CSV next to the ground truth.
//
// npm run legacy:score -- --truth legacy-data/ground-truth.json [--out legacy-data/score.csv]

async function readTruth(path: string): Promise<GroundTruth> {
  const truth = JSON.parse(await readFile(path, 'utf8')) as Partial<GroundTruth>;
  if (![truth.people, truth.companies, truth.defects].every(Array.isArray)) {
    throw new Error(`${path} has no people, companies and defects lists.`);
  }
  return truth as GroundTruth;
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

try {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      truth: { type: 'string', default: 'legacy-data/ground-truth.json' },
      out: { type: 'string' },
    },
  });
  const { people, defects, rejects, companies } = await scoreImport(await readTruth(values.truth));
  const rows: ScoreRow[] = [
    ['people', 'one expert', people.one],
    ['people', 'split across experts', people.split],
    ['people', 'merged with someone else', people.mergedWithOthers],
    ['people', 'not imported', people.notImported],
    ...Object.entries(defects)
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([type, { found, missed }]): ScoreRow[] => [
        ['defects', `${type} found`, found],
        ['defects', `${type} missed`, missed],
      ]),
    ['rows to reject', 'failed', rejects.failed],
    ['rows to reject', 'not failed', rejects.notFailed],
    ['rows to reject', 'failed but should not have', rejects.failedWrongly],
    ['other company names', 'matched to the right company', companies.right],
    ['other company names', 'matched to the wrong company', companies.wrong],
    ['other company names', 'made into a new company', companies.newCompany],
    ['other company names', 'not imported', companies.notImported],
  ];

  let section = '';
  for (const [name, metric, value] of rows) {
    if (name !== section) {
      section = name;
      console.log(`${name[0]?.toUpperCase()}${name.slice(1)}:`);
    }
    console.log(`  ${metric}: ${value}`);
  }

  const out = values.out ?? join(dirname(values.truth), 'score.csv');
  const csv = [['section', 'metric', 'value'], ...rows]
    .map((row) => row.map((cell) => csvCell(String(cell))).join(','))
    .join('\n');
  await writeFile(out, `${csv}\n`);
  console.log(`Saved to ${out}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
