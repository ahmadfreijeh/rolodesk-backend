import { findAllSectors } from '../repositories/sectors.repository.js';
import type { SectorView } from '../types/sectors.types.js';

export async function listSectors(): Promise<{ items: SectorView[] }> {
  return { items: await findAllSectors() };
}
