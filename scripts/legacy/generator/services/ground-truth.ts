import type {
  LegacyData,
  LegacyDefect,
  LegacyFile,
  LegacyGroundTruth,
  LegacyLineDamages,
  LegacyMessyData,
  LegacyOptions,
  LegacyTruthEntity,
} from '../../../../src/types/legacy.types.js';

const ROW_IDS: { [File in LegacyFile]: (data: LegacyData) => string[] } = {
  'experts.csv': (data) => data.experts.map((row) => row.expert_id),
  'clients.csv': (data) => data.clients.map((row) => row.client_id),
  'projects.csv': (data) => data.projects.map((row) => row.project_id),
};

// True if the row is written without its ID, so nothing can point at it.
function losesId(damages: LegacyLineDamages, file: LegacyFile, rowId: string): boolean {
  return damages[file].get(rowId)?.kind === 'no_id';
}

// Adds the line each defect is on. Line 1 is the header, and no value holds a
// line break, so every row is one line.
function withLines({ defects, data }: LegacyMessyData, damages: LegacyLineDamages): LegacyDefect[] {
  const lines = new Map<string, number>();
  for (const [file, rowIds] of Object.entries(ROW_IDS)) {
    rowIds(data).forEach((id, index) => lines.set(`${file}:${id}`, index + 2));
  }
  return defects.map(({ file, rowId, type, column, cleanValue, reject }) => {
    const line = lines.get(`${file}:${rowId}`);
    if (line === undefined || rowId === null) {
      throw new Error(`Defect ${type} points at a missing row: ${file} ${rowId}.`);
    }
    return {
      file,
      rowId: losesId(damages, file, rowId) ? null : rowId,
      line,
      type,
      column: column ?? null,
      cleanValue: cleanValue ?? null,
      reject: reject ?? false,
    };
  });
}

// What is really true about the files, and every defect in them.
export function buildGroundTruth(
  { seed, sizes }: LegacyOptions,
  messy: LegacyMessyData,
  damages: LegacyLineDamages,
): LegacyGroundTruth {
  // A row that lost its ID can't be listed by it.
  const withRealIds = (file: LegacyFile, entities: LegacyTruthEntity[]) =>
    entities.map((entity) => ({
      ...entity,
      rowIds: entity.rowIds.filter((id) => !losesId(damages, file, id)),
    }));
  return {
    seed,
    sizes,
    people: withRealIds('experts.csv', messy.people),
    clients: withRealIds('clients.csv', messy.clients),
    companies: messy.companies,
    owners: messy.owners.map((owner) => ({
      ...owner,
      rowIds: owner.rowIds.filter((id) => !losesId(damages, 'projects.csv', id)),
    })),
    defects: withLines(messy, damages),
  };
}
