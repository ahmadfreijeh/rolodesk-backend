// The day the export was "taken". Every date counts from here, never from
// today, so the same seed gives the same files on any day.
export const EXPORT_DATE = '2026-01-01';

// When the old CRM's records were created. Duplicates were entered last, so
// their IDs and times both come after everyone else's.
export const RECORDS_FROM = '2016-01-01';
export const DUPLICATES_FROM = '2025-07-01';

// Terms dates count back from here, a fixed day near the time the import is
// tested, so most compliance is still in date and some is about to expire.
export const TERMS_UNTIL = '2026-12-15';
export const TERMS_MAX_DAYS_BACK = 540;
