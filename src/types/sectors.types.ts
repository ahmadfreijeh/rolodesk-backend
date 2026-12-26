import type { Sector } from '@prisma/client';

// A sector as the API returns it.
export type SectorView = Pick<Sector, 'id' | 'name' | 'slug'>;
