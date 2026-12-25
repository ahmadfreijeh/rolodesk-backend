// The four fixed roles (PRD 01). Routes and the roles seeder both use this list.
export const ROLE_NAMES = ['RA', 'PM', 'CO', 'Admin'] as const;

export type RoleName = (typeof ROLE_NAMES)[number];
