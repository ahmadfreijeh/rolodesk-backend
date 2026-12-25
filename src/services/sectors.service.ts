import { findAllSectors } from '../repositories/sectors.repository.js';
import type { SectorView } from '../types/sectors.types.js';

// Not paged: the list is short and fixed (TASK-013).
export async function listSectors(): Promise<{ items: SectorView[] }> {
  return { items: await findAllSectors() };
}
