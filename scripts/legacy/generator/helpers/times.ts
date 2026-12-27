import type { Faker } from '@faker-js/faker';
import { fromDateOnly } from '../../../../src/lib/dates.js';
import { OFFICES } from '../constants/offices.js';

// Times in UTC, spread from one day up to another and in order, because the old
// CRM's IDs went up over time.
export function createdTimes(random: Faker, count: number, from: string, to: string): string[] {
  const start = fromDateOnly(from).getTime();
  const step = (fromDateOnly(to).getTime() - start) / count;
  return Array.from({ length: count }, (_, index) => {
    const time = start + (index + random.number.float({ min: 0, max: 0.999 })) * step;
    return `${new Date(time).toISOString().slice(0, 19)}Z`;
  });
}

// '2019-03-04T14:30:00Z' as an office typed it, in its own time: with an offset,
// with a zone name, or with nothing to say which zone it is.
export function inOfficeTime(
  random: Faker,
  time: string,
  style: 'offset' | 'name' | 'none',
): string {
  const { timeZone, names } = random.helpers.arrayElement(OFFICES);
  const date = new Date(time);
  const offset = offsetAt(date, timeZone);
  const [hours, minutes] = offset.slice(1).split(':').map(Number);
  const shift = (hours * 60 + minutes) * 60_000 * (offset.startsWith('-') ? -1 : 1);
  const local = new Date(date.getTime() + shift).toISOString().slice(0, 19);
  if (style === 'offset') {
    return `${local}${offset}`;
  }
  const text = local.replace('T', ' ');
  return style === 'name' ? `${text} ${names[offset]}` : text;
}

// The offset of a zone on that day, with summer time, such as '-04:00'.
function offsetAt(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'longOffset',
  }).formatToParts(date);
  const name = parts.find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';
  // UTC itself is written as just 'GMT'.
  return name.replace('GMT', '') || '+00:00';
}
