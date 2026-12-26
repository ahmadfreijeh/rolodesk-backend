// Calendar dates are passed around as 'YYYY-MM-DD' strings in UTC, and stored
// in Postgres `date` columns as midnight UTC.

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromDateOnly(text: string): Date {
  return new Date(`${text}T00:00:00.000Z`);
}
