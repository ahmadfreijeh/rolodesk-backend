import { ImportEntity } from '../../../../src/types/legacy-import.types.js';
import { prisma } from '../../../../src/repositories/prisma.js';
import { stageFiles } from '../services/stage.service.js';

// Stages the old CRM export into import_rows (PRD 06, TASK-031).
//
// npm run legacy:stage                          stages legacy-data/
// npm run legacy:stage -- --dir legacy-data     from another folder
// npm run legacy:stage -- --entity expert       one file only

const ENTITIES = Object.values(ImportEntity);

function readOptions(args: string[]): { dir: string; entity?: ImportEntity } {
  const options: { dir: string; entity?: ImportEntity } = { dir: 'legacy-data' };
  for (let i = 0; i < args.length; i += 2) {
    const [name, value] = [args[i], args[i + 1]];
    if (value === undefined || value.startsWith('--')) {
      throw new Error(`${name} needs a value.`);
    }
    if (name === '--dir') {
      options.dir = value;
    } else if (name === '--entity') {
      if (!ENTITIES.includes(value as ImportEntity)) {
        throw new Error(`--entity must be one of: ${ENTITIES.join(', ')}.`);
      }
      options.entity = value as ImportEntity;
    } else {
      throw new Error(`Unknown option ${name}. Use --dir or --entity.`);
    }
  }
  return options;
}

try {
  const summaries = await stageFiles(readOptions(process.argv.slice(2)));
  for (const { file, byStatus, unchanged } of summaries) {
    const counts = Object.entries(byStatus).map(([status, count]) => `${status} ${count}`);
    console.log(`${file}: ${[...counts, `unchanged ${unchanged}`].join(', ')}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
