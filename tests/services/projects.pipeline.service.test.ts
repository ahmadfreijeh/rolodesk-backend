import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFound } from '../../src/errors/index.js';
import { findCurrentCompanyIds } from '../../src/repositories/employments.repository.js';
import { findActiveExpertTimeZone } from '../../src/repositories/experts.repository.js';
import {
  createPipelineEntry,
  isExpertOnProject,
} from '../../src/repositories/pipeline-entries.repository.js';
import { findActiveProject } from '../../src/repositories/projects.repository.js';
import { addPipelineEntry, toPipelineEntryView } from '../../src/services/projects.service.js';
import {
  entryRecord,
  EXPERT_ID,
  PROJECT_ID,
  projectRecord,
  RA_ID,
} from '../helpers/projects.fixtures.js';

vi.mock('../../src/repositories/prisma.js', () => ({
  prisma: {},
  inTransaction: (run: (db: object) => unknown) => run({}),
}));
vi.mock('../../src/repositories/projects.repository.js');
vi.mock('../../src/repositories/pipeline-entries.repository.js');
vi.mock('../../src/repositories/experts.repository.js');
vi.mock('../../src/repositories/employments.repository.js');
vi.mock('../../src/repositories/calls.repository.js');

const { expert } = entryRecord();

describe('the time zone of an expert on a project', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(findActiveProject).mockResolvedValue(projectRecord());
    vi.mocked(isExpertOnProject).mockResolvedValue(false);
    vi.mocked(findCurrentCompanyIds).mockResolvedValue([]);
    vi.mocked(createPipelineEntry).mockResolvedValue(entryRecord());
  });

  it.each(['Europe/Paris', null])('is saved when the expert is added: %s', async (timeZone) => {
    vi.mocked(findActiveExpertTimeZone).mockResolvedValue({ timeZone });
    await addPipelineEntry(PROJECT_ID, { expertId: EXPERT_ID }, RA_ID);
    expect(createPipelineEntry).toHaveBeenCalledWith(
      expect.objectContaining({ timeZoneSnapshot: timeZone }),
      expect.anything(),
    );
  });

  it('does not add an expert who is missing or deleted', async () => {
    vi.mocked(findActiveExpertTimeZone).mockResolvedValue(null);
    await expect(addPipelineEntry(PROJECT_ID, { expertId: EXPERT_ID }, RA_ID)).rejects.toThrow(
      NotFound,
    );
    expect(createPipelineEntry).not.toHaveBeenCalled();
  });

  it('stays the same when the expert changes theirs', () => {
    const entry = entryRecord({
      timeZoneSnapshot: 'Europe/Paris',
      expert: { ...expert, timeZone: 'Asia/Dubai' },
    });
    expect(toPipelineEntryView(entry).expert.timeZone).toBe('Europe/Paris');
  });

  it("is the expert's current one when none was saved", () => {
    const entry = entryRecord({ expert: { ...expert, timeZone: 'Asia/Dubai' } });
    expect(toPipelineEntryView(entry).expert.timeZone).toBe('Asia/Dubai');
  });
});
