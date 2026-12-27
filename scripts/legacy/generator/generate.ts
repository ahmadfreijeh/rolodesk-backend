import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  LegacyData,
  LegacyGroundTruth,
  LegacyLineDamages,
} from '../../../src/types/legacy.types.js';
import { CLIENT_COLUMNS, EXPERT_COLUMNS, PROJECT_COLUMNS } from './constants/columns.js';
import { toCsv } from './helpers/csv.js';
import { readOptions } from './helpers/options.js';
import { plantBadValues } from './services/bad-values.js';
import { buildCleanData } from './services/clean-data.js';
import { plantDuplicates } from './services/duplicates.js';
import { buildGroundTruth } from './services/ground-truth.js';

// Writes a fake export of the old CRM: three CSV files and ground-truth.json.
// Clean data is built first (TASK-027), then duplicates and company name
// variants (TASK-028), then bad values and rows to reject (TASK-029). The same
// seed and sizes always give the same files.
//
// npm run legacy:generate
// npm run legacy:generate -- --seed 7 --experts 50 --clients 5 --projects 10

function toFiles(
  data: LegacyData,
  damages: LegacyLineDamages,
  truth: LegacyGroundTruth,
): Record<string, string> {
  return {
    'experts.csv': toCsv(EXPERT_COLUMNS, data.experts, damages['experts.csv']),
    'clients.csv': toCsv(CLIENT_COLUMNS, data.clients, damages['clients.csv']),
    'projects.csv': toCsv(PROJECT_COLUMNS, data.projects, damages['projects.csv']),
    'ground-truth.json': JSON.stringify(truth, null, 2) + '\n',
  };
}

try {
  const options = readOptions(process.argv.slice(2));
  const messy = plantDuplicates(options.seed, buildCleanData(options.seed, options.sizes));
  const { data } = messy;
  const damages = plantBadValues(options.seed, messy);
  const files = toFiles(data, damages, buildGroundTruth(options, messy, damages));
  await mkdir(options.out, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(options.out, name), text, 'utf8');
  }
  console.log(`Wrote ${Object.keys(files).join(', ')} to ${options.out} (seed ${options.seed}).`);
  console.log(
    `Experts: ${data.experts.length}, clients: ${data.clients.length}, projects: ${data.projects.length}`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
