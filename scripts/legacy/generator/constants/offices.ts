import type { LegacyOffice } from '../../../../src/types/legacy.types.js';

// Where the old CRM's records were typed.
export const OFFICES: LegacyOffice[] = [
  { timeZone: 'America/New_York', names: { '-05:00': 'EST', '-04:00': 'EDT' } },
  { timeZone: 'Europe/London', names: { '+00:00': 'GMT', '+01:00': 'BST' } },
  { timeZone: 'Europe/Paris', names: { '+01:00': 'CET', '+02:00': 'CEST' } },
  { timeZone: 'Asia/Dubai', names: { '+04:00': 'GST' } },
  { timeZone: 'Asia/Singapore', names: { '+08:00': 'SGT' } },
];
