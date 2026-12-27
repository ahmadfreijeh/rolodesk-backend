import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { logger } from '../../../../src/lib/logger.js';
import { IMPORT_FILES } from '../../../../src/types/legacy-import.types.js';
import type { StageOptions, StageSummary } from '../../../../src/types/legacy-import.types.js';
import { upsertStagedRow } from '../repositories/import-rows.repository.js';
import { readCsv } from '../rules/csv.js';
import { stageRow } from '../rules/stage-row.js';

// Reads the export's CSV files into import_rows, clients then experts then
// projects (PRD 06). The only step that reads the files.
export async function stageFiles({ dir, entity }: StageOptions): Promise<StageSummary[]> {
  const files = IMPORT_FILES.filter((file) => entity === undefined || file.entity === entity);

  // All files must be there before anything is staged.
  const missing: string[] = [];
  for (const { file } of files) {
    await access(join(dir, file)).catch(() => missing.push(file));
  }
  if (missing.length > 0) {
    throw new Error(`Missing in ${dir}: ${missing.join(', ')}.`);
  }

  const summaries: StageSummary[] = [];
  for (const importFile of files) {
    const { lines } = readCsv(await readFile(join(dir, importFile.file), 'utf8'));
    const summary: StageSummary = {
      entity: importFile.entity,
      file: importFile.file,
      byStatus: {},
      unchanged: 0,
    };
    for (const csvLine of lines) {
      const row = stageRow(importFile, csvLine);
      if (await upsertStagedRow(row)) {
        summary.byStatus[row.status] = (summary.byStatus[row.status] ?? 0) + 1;
      } else {
        summary.unchanged++;
      }
    }
    logger.info(summary, `Staged ${importFile.file}`);
    summaries.push(summary);
  }
  return summaries;
}
