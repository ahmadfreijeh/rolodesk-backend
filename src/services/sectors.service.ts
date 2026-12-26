import { RuleBroken } from '../errors/index.js';
import { countSectors, findAllSectors } from '../repositories/sectors.repository.js';
import type { Db } from '../types/db.types.js';
import type { SectorView } from '../types/sectors.types.js';

// Not paged: the list is short and fixed (TASK-013).
export async function listSectors(): Promise<{ items: SectorView[] }> {
  return { items: await findAllSectors() };
}

// Other modules call this to check sector IDs before linking them. Takes the
// caller's transaction, if any. The IDs must have no duplicates.
export async function assertSectorsExist(ids: number[], db?: Db): Promise<void> {
  if ((await countSectors(ids, db)) !== ids.length) {
    throw new RuleBroken('One or more sectors are not on the list');
  }
}
