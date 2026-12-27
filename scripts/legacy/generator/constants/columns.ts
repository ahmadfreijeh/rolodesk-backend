import type {
  LegacyClientRow,
  LegacyExpertRow,
  LegacyProjectRow,
} from '../../../../src/types/legacy.types.js';

// The first column of each file is the row's ID.
export const EXPERT_COLUMNS: (keyof LegacyExpertRow)[] = [
  'expert_id',
  'name',
  'email',
  'phone',
  'country',
  'bio',
  'hourly_rate',
  'currency',
  'sectors',
  'employment_history',
  'terms_signed_date',
  'conflict_check',
  'created_at',
];
export const CLIENT_COLUMNS: (keyof LegacyClientRow)[] = [
  'client_id',
  'name',
  'type',
  'contact_1_name',
  'contact_1_email',
  'contact_1_phone',
  'contact_2_name',
  'contact_2_email',
  'contact_2_phone',
  'contact_3_name',
  'contact_3_email',
  'contact_3_phone',
  'created_at',
];
export const PROJECT_COLUMNS: (keyof LegacyProjectRow)[] = [
  'project_id',
  'client_id',
  'main_contact',
  'owner',
  'owner_email',
  'brief',
  'restricted_companies',
  'call_budget',
  'status',
  'created_at',
];
