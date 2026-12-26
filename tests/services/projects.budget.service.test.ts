import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sumCreditsByProject, sumProjectCredits } from '../../src/repositories/calls.repository.js';
import { findPipelineEntries } from '../../src/repositories/pipeline-entries.repository.js';
import { findActiveProject, findProjects } from '../../src/repositories/projects.repository.js';
import { getProject, listProjects, toProjectView } from '../../src/services/projects.service.js';
import { PROJECT_ID, projectRecord } from '../helpers/projects.fixtures.js';

vi.mock('../../src/repositories/prisma.js', () => ({
  prisma: {},
  inTransaction: vi.fn((work: (db: unknown) => unknown) => work({})),
}));
vi.mock('../../src/repositories/calls.repository.js', () => ({
  CALL_INCLUDE: {},
  hasCall: vi.fn(),
  createCall: vi.fn(),
  updateCallCompletion: vi.fn(),
  voidCall: vi.fn(),
  sumProjectCredits: vi.fn(),
  sumCreditsByProject: vi.fn(),
}));
vi.mock('../../src/repositories/pipeline-entries.repository.js', () => ({
  findPipelineEntries: vi.fn(),
  isExpertOnProject: vi.fn(),
  createPipelineEntry: vi.fn(),
  lockPipelineEntry: vi.fn(),
  updatePipelineEntryStage: vi.fn(),
}));
vi.mock('../../src/repositories/projects.repository.js', () => ({
  findActiveProject: vi.fn(),
  findProjects: vi.fn(),
  lockActiveProject: vi.fn(),
}));

const OTHER_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a0aa';
const budget = (credits: number | string) => new Prisma.Decimal(credits);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('toProjectView budget fields (TASK-026)', () => {
  it('shows 1.25 used on a budget of 1 as over budget', () => {
    const view = toProjectView(projectRecord({ callBudgetCredits: budget(1) }), 1.25);

    expect(view).toMatchObject({ callBudgetCredits: 1, creditsUsed: 1.25, overBudget: true });
  });

  it('shows a project with no credits used as not over budget', () => {
    const view = toProjectView(projectRecord({ callBudgetCredits: budget(1) }), 0);

    expect(view).toMatchObject({ creditsUsed: 0, overBudget: false });
  });

  it('is not over budget when the credits used are exactly the budget', () => {
    const view = toProjectView(projectRecord({ callBudgetCredits: budget('12.5') }), 12.5);

    expect(view).toMatchObject({ creditsUsed: 12.5, overBudget: false });
  });

  it('is not over budget below the budget', () => {
    expect(toProjectView(projectRecord({ callBudgetCredits: budget(1) }), 0.75).overBudget).toBe(
      false,
    );
  });
});

describe('listProjects budget fields (TASK-026)', () => {
  it('loads the sums for the whole page with one sumCreditsByProject call', async () => {
    vi.mocked(findProjects).mockResolvedValue({
      items: [
        projectRecord({ callBudgetCredits: budget(1) }),
        projectRecord({ id: OTHER_ID, callBudgetCredits: budget(5) }),
      ],
      total: 2,
    });
    vi.mocked(sumCreditsByProject).mockResolvedValue(
      new Map([
        [PROJECT_ID, 1.25],
        [OTHER_ID, 0],
      ]),
    );

    const page = await listProjects({ page: 1, pageSize: 20 });

    expect(sumCreditsByProject).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sumCreditsByProject).mock.calls[0][0]).toEqual([PROJECT_ID, OTHER_ID]);
    expect(sumProjectCredits).not.toHaveBeenCalled();
    expect(page.items[0]).toMatchObject({ id: PROJECT_ID, creditsUsed: 1.25, overBudget: true });
    expect(page.items[1]).toMatchObject({ id: OTHER_ID, creditsUsed: 0, overBudget: false });
  });
});

describe('getProject budget fields (TASK-026)', () => {
  it('returns the credits used on this project and whether it is over budget', async () => {
    vi.mocked(findActiveProject).mockResolvedValue(projectRecord({ callBudgetCredits: budget(1) }));
    vi.mocked(findPipelineEntries).mockResolvedValue([]);
    vi.mocked(sumProjectCredits).mockResolvedValue(1.25);

    const project = await getProject(PROJECT_ID);

    expect(vi.mocked(sumProjectCredits).mock.calls[0][0]).toBe(PROJECT_ID);
    expect(project).toMatchObject({ creditsUsed: 1.25, overBudget: true });
  });
});
