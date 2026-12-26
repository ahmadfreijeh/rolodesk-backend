import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fromDateOnly } from '../../src/lib/dates.js';
import {
  clearExpiringSoon,
  findExpiryCandidates,
  setExpiringSoon,
} from '../../src/repositories/experts.repository.js';
import { flagExpiringCompliance } from '../../src/services/experts.service.js';
import { EXPIRY_CHUNK_SIZE } from '../../src/types/experts.types.js';
import type { ExpiryCandidate } from '../../src/types/experts.types.js';

vi.mock('../../src/repositories/experts.repository.js');

const NOW = new Date('2026-12-26T06:00:00Z');
const EXPIRES_IN_A_WEEK = '2026-01-02';

function candidate(
  id: string,
  signed: string,
  overrides: Partial<ExpiryCandidate> = {},
): ExpiryCandidate {
  return {
    id,
    termsSignedAt: fromDateOnly(signed),
    conflictCheckPassed: true,
    expiringSoon: false,
    ...overrides,
  };
}

// Pages by ID like the real query.
function useExperts(experts: ExpiryCandidate[]): void {
  vi.mocked(findExpiryCandidates).mockImplementation(async ({ afterId, take }) =>
    experts.filter(({ id }) => afterId === undefined || id > afterId).slice(0, take),
  );
}

describe('flagExpiringCompliance', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(setExpiringSoon).mockResolvedValue(true);
  });

  it.each([
    ['expires tomorrow', '2025-12-27', true],
    ['expires in exactly 30 days', '2026-01-25', true],
    ['expires in 31 days', '2026-01-26', false],
    ['expired today', '2025-12-26', false],
  ])('%s: signed %s, flagged %s', async (_case, signed, flagged) => {
    useExperts([candidate('a', signed)]);
    expect(await flagExpiringCompliance(NOW)).toHaveLength(flagged ? 1 : 0);
    expect(setExpiringSoon).toHaveBeenCalledTimes(flagged ? 1 : 0);
  });

  it('returns an expert who already has the badge without writing it again', async () => {
    useExperts([candidate('a', EXPIRES_IN_A_WEEK, { expiringSoon: true })]);
    expect(await flagExpiringCompliance(NOW)).toEqual([{ expertId: 'a', expiresOn: '2027-01-02' }]);
    expect(setExpiringSoon).not.toHaveBeenCalled();
  });

  it('clears the badge when compliance expired or the conflict check failed', async () => {
    useExperts([
      candidate('a', '2025-12-26', { expiringSoon: true }),
      candidate('b', EXPIRES_IN_A_WEEK, { expiringSoon: true, conflictCheckPassed: false }),
    ]);
    expect(await flagExpiringCompliance(NOW)).toEqual([]);
    expect(clearExpiringSoon).toHaveBeenCalledWith(['a', 'b']);
  });

  it('leaves out an expert whose compliance changed since it was read', async () => {
    vi.mocked(setExpiringSoon).mockResolvedValue(false);
    useExperts([candidate('a', EXPIRES_IN_A_WEEK)]);
    expect(await flagExpiringCompliance(NOW)).toEqual([]);
  });

  it.each([0, 1, EXPIRY_CHUNK_SIZE - 1, EXPIRY_CHUNK_SIZE, EXPIRY_CHUNK_SIZE * 2 + 20])(
    'goes through %i experts in chunks, each one once',
    async (count) => {
      const ids = Array.from({ length: count }, (_, i) => String(i).padStart(4, '0'));
      useExperts(ids.map((id) => candidate(id, EXPIRES_IN_A_WEEK)));

      const flagged = await flagExpiringCompliance(NOW);

      expect(flagged.map(({ expertId }) => expertId)).toEqual(ids);
      for (const [input] of vi.mocked(findExpiryCandidates).mock.calls) {
        expect(input.take).toBe(EXPIRY_CHUNK_SIZE);
      }
    },
  );
});
