// Calendar dates are passed around as 'YYYY-MM-DD' strings in UTC, and stored
// in Postgres `date` columns as midnight UTC.

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromDateOnly(text: string): Date {
  return new Date(`${text}T00:00:00.000Z`);
}

// Today's date in UTC, e.g. '2026-12-26'.
export function todayUtc(now: Date = new Date()): string {
  return toDateOnly(now);
}

export function addDays(text: string, days: number): string {
  const date = fromDateOnly(text);
  date.setUTCDate(date.getUTCDate() + days);
  return toDateOnly(date);
}

// The same day one year later. 29 February rolls over to 1 March.
export function addOneYear(text: string): string {
  const date = fromDateOnly(text);
  return toDateOnly(
    new Date(Date.UTC(date.getUTCFullYear() + 1, date.getUTCMonth(), date.getUTCDate())),
  );
}
