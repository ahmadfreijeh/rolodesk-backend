import { describe, expect, it } from 'vitest';
import { bookCallBody, completeCallBody } from '../../src/schemas/projects.schema.js';

const FUTURE = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const PAST = new Date(Date.now() - 60 * 1000).toISOString();

// TASK-023: startsAt is a UTC timestamp in the future, plannedMinutes 1 to 480.
describe('bookCallBody', () => {
  it('accepts a future UTC start and turns it into a Date', () => {
    const result = bookCallBody.safeParse({ startsAt: FUTURE, plannedMinutes: 60 });

    expect(result.success).toBe(true);
    expect(result.data?.startsAt).toBeInstanceOf(Date);
    expect(result.data?.startsAt.toISOString()).toBe(FUTURE);
  });

  it.each([1, 480])('accepts %i planned minutes', (plannedMinutes) => {
    expect(bookCallBody.safeParse({ startsAt: FUTURE, plannedMinutes }).success).toBe(true);
  });

  it('rejects a start in the past', () => {
    expect(bookCallBody.safeParse({ startsAt: PAST, plannedMinutes: 60 }).success).toBe(false);
  });

  it('rejects a start with an offset instead of Z', () => {
    expect(
      bookCallBody.safeParse({ startsAt: '2099-01-05T14:00:00+02:00', plannedMinutes: 60 }).success,
    ).toBe(false);
  });

  it.each([0, 481, 1.5, -30])('rejects %d planned minutes', (plannedMinutes) => {
    expect(bookCallBody.safeParse({ startsAt: FUTURE, plannedMinutes }).success).toBe(false);
  });

  it('rejects a missing field', () => {
    expect(bookCallBody.safeParse({ startsAt: FUTURE }).success).toBe(false);
    expect(bookCallBody.safeParse({ plannedMinutes: 60 }).success).toBe(false);
  });
});

// TASK-024: actualMinutes 1 to 480.
describe('completeCallBody', () => {
  it.each([1, 37, 480])('accepts %i actual minutes', (actualMinutes) => {
    expect(completeCallBody.safeParse({ actualMinutes }).success).toBe(true);
  });

  it.each([0, 481, 1.5])('rejects %d actual minutes', (actualMinutes) => {
    expect(completeCallBody.safeParse({ actualMinutes }).success).toBe(false);
  });

  it('rejects a missing actualMinutes', () => {
    expect(completeCallBody.safeParse({}).success).toBe(false);
  });
});
