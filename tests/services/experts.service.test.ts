import { describe, expect, it } from 'vitest';
import { fromDateOnly } from '../../src/lib/dates.js';
import { complianceStatus } from '../../src/services/experts.service.js';
import { COMPLIANCE_STATUSES } from '../../src/types/experts.types.js';

// TASK-015: complete while the check passed and today (UTC) is before the
// anniversary of the terms date. The clock is passed in, so it is fixed here.
describe('complianceStatus', () => {
  const signed = { termsSignedAt: fromDateOnly('2026-01-15'), conflictCheckPassed: true };

  it('is complete on the day before the anniversary', () => {
    expect(complianceStatus(signed, new Date('2027-01-14T23:59:59Z'))).toBe(
      COMPLIANCE_STATUSES.complete,
    );
  });

  it('is not complete on the anniversary', () => {
    expect(complianceStatus(signed, new Date('2027-01-15T00:00:00Z'))).toBe(
      COMPLIANCE_STATUSES.notComplete,
    );
  });

  it('is complete on the day the terms were signed', () => {
    expect(complianceStatus(signed, new Date('2026-01-15T00:00:00Z'))).toBe(
      COMPLIANCE_STATUSES.complete,
    );
  });

  it('is not complete when the conflict check failed', () => {
    expect(
      complianceStatus({ ...signed, conflictCheckPassed: false }, new Date('2026-06-01T00:00:00Z')),
    ).toBe(COMPLIANCE_STATUSES.notComplete);
  });

  it('is not complete when nothing is recorded', () => {
    expect(
      complianceStatus(
        { termsSignedAt: null, conflictCheckPassed: null },
        new Date('2026-06-01T00:00:00Z'),
      ),
    ).toBe(COMPLIANCE_STATUSES.notComplete);
  });
});
