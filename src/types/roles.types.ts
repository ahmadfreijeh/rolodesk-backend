// The four fixed roles (PRD 01). Routes use ROLES (e.g. requireRole(ROLES.RA)),
// and the roles seeder uses ROLE_NAMES.
export const ROLES = {
  RA: 'RA',
  PM: 'PM',
  CO: 'CO',
  Admin: 'Admin',
} as const;

export const ROLE_NAMES = Object.values(ROLES);

export type RoleName = (typeof ROLES)[keyof typeof ROLES];
