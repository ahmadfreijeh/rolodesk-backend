import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Conflict, NotFound, RuleBroken } from '../../src/errors/index.js';
import {
  createCall,
  hasCall,
  sumProjectCredits,
  updateCallCompletion,
  voidCall,
} from '../../src/repositories/calls.repository.js';
import { findActiveExpertRate } from '../../src/repositories/experts.repository.js';
import {
  findPipelineEntries,
  lockPipelineEntry,
  updatePipelineEntryStage,
} from '../../src/repositories/pipeline-entries.repository.js';
import {
  findActiveProject,
  lockActiveProject,
} from '../../src/repositories/projects.repository.js';
import {
  bookCall,
  completeCall,
  getProject,
  moveStage,
} from '../../src/services/projects.service.js';
import type { CallCompletionData } from '../../src/types/projects.types.js';
import {
  CALL_ID,
  ENTRY_ID,
  EXPERT_ID,
  PROJECT_ID,
  RA_ID,
  callRecord,
  entryRecord,
  projectRecord,
} from '../helpers/projects.fixtures.js';

// The transaction client the services get from inTransaction. Every
// repository call inside the transaction must receive it.
const TX = vi.hoisted(() => ({ tx: true }));

vi.mock('../../src/repositories/prisma.js', () => ({
  prisma: {},
  inTransaction: vi.fn((work: (db: unknown) => unknown) => work(TX)),
}));
vi.mock('../../src/repositories/calls.repository.js', () => ({
  CALL_INCLUDE: {},
  hasCall: vi.fn(),
  createCall: vi.fn(),
  updateCallCompletion: vi.fn(),
  voidCall: vi.fn(),
  sumProjectCredits: vi.fn(),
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
// Only the rate lookup is replaced: the rate is read through experts.service.
vi.mock('../../src/repositories/experts.repository.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/repositories/experts.repository.js')>()),
  findActiveExpertRate: vi.fn(),
}));

const START = new Date('2027-01-05T14:00:00Z');

beforeEach(() => {
  vi.clearAllMocks();
});

// The entry after a stage update: same as before but with the new stage.
function echoStageUpdate(call = entryRecord().call) {
  vi.mocked(updatePipelineEntryStage).mockImplementation(async (_id, data) =>
    entryRecord({ stage: data.stage, reason: data.reason, call }),
  );
}

describe('bookCall (TASK-023)', () => {
  function setup({
    project = projectRecord(),
    entry = entryRecord(),
    called = false,
    used = 0,
    rate = { hourlyRate: new Prisma.Decimal(300), currency: 'EUR' },
  }: {
    project?: ReturnType<typeof projectRecord> | null;
    entry?: ReturnType<typeof entryRecord> | null;
    called?: boolean;
    used?: number;
    rate?: { hourlyRate: Prisma.Decimal; currency: string } | null;
  } = {}) {
    vi.mocked(lockActiveProject).mockResolvedValue(project);
    vi.mocked(lockPipelineEntry).mockResolvedValue(entry);
    vi.mocked(hasCall).mockResolvedValue(called);
    vi.mocked(sumProjectCredits).mockResolvedValue(used);
    vi.mocked(findActiveExpertRate).mockResolvedValue(rate);
    vi.mocked(createCall).mockImplementation(async (data) =>
      callRecord({
        startsAt: data.startsAt,
        plannedMinutes: data.plannedMinutes,
        billableMinutes: data.billableMinutes,
        rateSnapshot: data.rateSnapshot,
        currencySnapshot: data.currencySnapshot,
        feeAmount: data.feeAmount,
        credits: new Prisma.Decimal(data.credits),
      }),
    );
    echoStageUpdate();
  }

  const book = (plannedMinutes = 60) =>
    bookCall(PROJECT_ID, ENTRY_ID, { startsAt: START, plannedMinutes }, RA_ID);

  it('creates a Scheduled call booked by the RA and moves the entry to Scheduled', async () => {
    setup();

    const view = await book(60);

    expect(createCall).toHaveBeenCalledWith(
      {
        pipelineEntryId: ENTRY_ID,
        startsAt: START,
        plannedMinutes: 60,
        status: 'Scheduled',
        billableMinutes: 60,
        rateSnapshot: new Prisma.Decimal(300),
        currencySnapshot: 'EUR',
        feeAmount: new Prisma.Decimal(300),
        credits: 1,
        bookedById: RA_ID,
      },
      TX,
    );
    expect(updatePipelineEntryStage).toHaveBeenCalledWith(
      ENTRY_ID,
      { stage: 'Scheduled', reason: null, updatedById: RA_ID },
      TX,
    );
    expect(view).toEqual({
      id: CALL_ID,
      status: 'Scheduled',
      startsAt: START,
      plannedMinutes: 60,
      actualMinutes: null,
      billableMinutes: 60,
      credits: 1,
      fee: { amount: 300, currency: 'EUR' },
      bookedBy: { id: RA_ID, name: 'Seed RA' },
      completedBy: null,
      completedAt: null,
    });
  });

  it("locks the expert's rate and currency, read inside the transaction", async () => {
    setup({ rate: { hourlyRate: new Prisma.Decimal('16.46'), currency: 'KWD' } });

    await book(37);

    expect(findActiveExpertRate).toHaveBeenCalledWith(EXPERT_ID, TX);
    const data = vi.mocked(createCall).mock.calls[0][0];
    expect(data).toMatchObject({ billableMinutes: 45, currencySnapshot: 'KWD', credits: 0.75 });
    expect(data.rateSnapshot.toString()).toBe('16.46');
    expect(data.feeAmount.toString()).toBe('12.345');
  });

  it('throws 404 "Expert not found" when the expert was deleted', async () => {
    setup({ rate: null });

    await expect(book()).rejects.toEqual(new NotFound('Expert not found'));
    expect(createCall).not.toHaveBeenCalled();
  });

  it('locks the project and the entry inside the transaction', async () => {
    setup();

    await book();

    expect(lockActiveProject).toHaveBeenCalledWith(PROJECT_ID, TX);
    expect(lockPipelineEntry).toHaveBeenCalledWith(ENTRY_ID, PROJECT_ID, TX);
    expect(sumProjectCredits).toHaveBeenCalledWith(PROJECT_ID, TX);
  });

  it('throws 404 "Project not found" for a missing project', async () => {
    setup({ project: null });

    await expect(book()).rejects.toEqual(new NotFound('Project not found'));
    expect(lockPipelineEntry).not.toHaveBeenCalled();
  });

  it('throws 404 "Pipeline entry not found" for an entry that is not on this project', async () => {
    setup({ entry: null });

    await expect(book()).rejects.toEqual(new NotFound('Pipeline entry not found'));
  });

  it('checks the entry before the project status: a missing entry on a closed project is 404', async () => {
    setup({ project: projectRecord({ status: 'Closed' }), entry: null });

    await expect(book()).rejects.toBeInstanceOf(NotFound);
  });

  it('throws 422 "This project is closed" on a closed project', async () => {
    setup({ project: projectRecord({ status: 'Closed' }) });

    await expect(book()).rejects.toEqual(new RuleBroken('This project is closed'));
    expect(createCall).not.toHaveBeenCalled();
  });

  it('throws 422 for a closed project before checking for an existing call', async () => {
    setup({ project: projectRecord({ status: 'Closed' }), called: true });

    await expect(book()).rejects.toBeInstanceOf(RuleBroken);
  });

  it('throws 409 when the entry already has a call, even though it is now at Scheduled', async () => {
    setup({ entry: entryRecord({ stage: 'Scheduled' }), called: true });

    await expect(book()).rejects.toEqual(
      new Conflict('The expert already has a call on this project'),
    );
    expect(createCall).not.toHaveBeenCalled();
  });

  it.each(['Sourced', 'Screened', 'Proposed'] as const)(
    'throws 422 for an expert at %s',
    async (stage) => {
      setup({ entry: entryRecord({ stage }) });

      await expect(book()).rejects.toEqual(
        new RuleBroken(`A call can only be booked for a Selected expert. The expert is ${stage}`),
      );
      expect(createCall).not.toHaveBeenCalled();
      expect(updatePipelineEntryStage).not.toHaveBeenCalled();
    },
  );

  it('throws 422 with the total and the budget when the booking goes over the budget', async () => {
    // 8 used + 135 minutes (2.25 credits) = 10.25 of 10.
    setup({ used: 8 });

    await expect(book(135)).rejects.toEqual(
      new RuleBroken('This call would take the project over its call budget: 10.25 of 10 credits'),
    );
    expect(createCall).not.toHaveBeenCalled();
  });

  it('uses billable planned minutes for the budget: 1 minute counts as 30', async () => {
    // 9.75 used + 30 billable minutes (0.5) = 10.25 of 10.
    setup({ used: 9.75 });

    await expect(book(1)).rejects.toBeInstanceOf(RuleBroken);
  });

  it('allows a booking that lands exactly on the budget', async () => {
    // 8 used + 120 minutes (2 credits) = 10 of 10.
    setup({ used: 8 });

    await expect(book(120)).resolves.toMatchObject({ status: 'Scheduled' });
    expect(createCall).toHaveBeenCalled();
  });

  it('throws 409 when another booking got the unique key first', async () => {
    setup();
    vi.mocked(createCall).mockResolvedValue(null);

    await expect(book()).rejects.toBeInstanceOf(Conflict);
    expect(updatePipelineEntryStage).not.toHaveBeenCalled();
  });
});

describe('completeCall (TASK-024)', () => {
  // A call booked for 60 minutes at the locked rate.
  const scheduled = (rateSnapshot = new Prisma.Decimal(300), currencySnapshot = 'EUR') =>
    callRecord({
      status: 'Scheduled',
      plannedMinutes: 60,
      billableMinutes: 60,
      rateSnapshot,
      currencySnapshot,
      feeAmount: rateSnapshot,
      credits: new Prisma.Decimal(1),
    });

  function setup({
    project = projectRecord(),
    entry = entryRecord({ stage: 'Scheduled', call: scheduled() }),
    rate = { hourlyRate: new Prisma.Decimal(500), currency: 'EUR' },
  }: {
    project?: ReturnType<typeof projectRecord> | null;
    entry?: ReturnType<typeof entryRecord> | null;
    rate?: { hourlyRate: Prisma.Decimal; currency: string } | null;
  } = {}) {
    vi.mocked(findActiveProject).mockResolvedValue(project);
    vi.mocked(lockPipelineEntry).mockResolvedValue(entry);
    vi.mocked(findActiveExpertRate).mockResolvedValue(rate);
    vi.mocked(updateCallCompletion).mockImplementation(async (id, data) =>
      callRecord({
        id,
        status: data.status,
        actualMinutes: data.actualMinutes,
        billableMinutes: data.billableMinutes,
        rateSnapshot: data.rateSnapshot,
        currencySnapshot: data.currencySnapshot,
        feeAmount: data.feeAmount,
        credits: new Prisma.Decimal(data.credits),
        completedById: data.completedById,
        completedAt: data.completedAt,
        completedBy: { id: RA_ID, name: 'Seed RA' },
      }),
    );
    echoStageUpdate();
  }

  const complete = (actualMinutes = 37) =>
    completeCall(PROJECT_ID, ENTRY_ID, { actualMinutes }, RA_ID);

  function savedData(): CallCompletionData {
    return vi.mocked(updateCallCompletion).mock.calls[0][1];
  }

  it('37 minutes at 300 EUR gives 45 billable minutes, 0.75 credits and a 225.00 EUR fee', async () => {
    setup();

    const view = await complete(37);

    expect(view).toMatchObject({
      status: 'Completed',
      actualMinutes: 37,
      billableMinutes: 45,
      credits: 0.75,
      fee: { amount: 225, currency: 'EUR' },
      completedBy: { id: RA_ID, name: 'Seed RA' },
    });
    expect(view.completedAt).toBeInstanceOf(Date);
  });

  it('saves the minutes, the rate and currency snapshot, the fee, the credits and who completed it', async () => {
    setup();

    await complete(37);

    expect(updateCallCompletion).toHaveBeenCalledWith(CALL_ID, expect.any(Object), TX);
    const data = savedData();
    expect(data).toMatchObject({
      status: 'Completed',
      actualMinutes: 37,
      billableMinutes: 45,
      currencySnapshot: 'EUR',
      credits: 0.75,
      completedById: RA_ID,
    });
    expect(data.rateSnapshot.toString()).toBe('300');
    expect(data.feeAmount.toFixed(2)).toBe('225.00');
    expect(data.completedAt).toBeInstanceOf(Date);
  });

  it('moves the entry to Completed', async () => {
    setup();

    await complete();

    expect(updatePipelineEntryStage).toHaveBeenCalledWith(
      ENTRY_ID,
      { stage: 'Completed', reason: null, updatedById: RA_ID },
      TX,
    );
  });

  it("uses the rate locked at booking, not the expert's current rate", async () => {
    // Booked at 300 EUR; the expert now earns 500 EUR.
    setup();

    await complete(37);

    expect(findActiveExpertRate).not.toHaveBeenCalled();
    expect(savedData().rateSnapshot.toString()).toBe('300');
    expect(savedData().feeAmount.toFixed(2)).toBe('225.00');
  });

  it('overwrites the booked fee and credits when the call runs longer than planned', async () => {
    setup();

    const view = await complete(80);

    expect(view).toMatchObject({ billableMinutes: 90, credits: 1.5, fee: { amount: 450 } });
  });

  it('a call booked before rates were locked reads the rate of the entry expert inside the transaction', async () => {
    setup({
      entry: entryRecord({
        stage: 'Scheduled',
        call: callRecord({ status: 'Scheduled', plannedMinutes: 60 }),
      }),
      rate: { hourlyRate: new Prisma.Decimal(300), currency: 'EUR' },
    });

    await complete(37);

    expect(findActiveExpertRate).toHaveBeenCalledWith(EXPERT_ID, TX);
    expect(savedData().feeAmount.toFixed(2)).toBe('225.00');
  });

  it('10 minutes gives 30 billable minutes and 0.5 credits', async () => {
    setup();

    const view = await complete(10);

    expect(view).toMatchObject({ billableMinutes: 30, credits: 0.5, fee: { amount: 150 } });
  });

  it('gives a JPY fee with no decimals', async () => {
    setup({
      entry: entryRecord({ stage: 'Scheduled', call: scheduled(new Prisma.Decimal(20001), 'JPY') }),
    });

    await complete(37);

    expect(savedData().feeAmount.toString()).toBe('15001');
    expect(savedData().currencySnapshot).toBe('JPY');
  });

  it('gives a KWD fee with 3 decimals', async () => {
    setup({
      entry: entryRecord({
        stage: 'Scheduled',
        call: scheduled(new Prisma.Decimal('16.46'), 'KWD'),
      }),
    });

    await complete(37);

    expect(savedData().feeAmount.toString()).toBe('12.345');
  });

  it("keeps the saved fee when the expert's rate changes later", async () => {
    // The call was completed at 300 EUR; the expert now earns 500 EUR.
    const completed = callRecord({
      status: 'Completed',
      actualMinutes: 37,
      billableMinutes: 45,
      rateSnapshot: new Prisma.Decimal(300),
      currencySnapshot: 'EUR',
      feeAmount: new Prisma.Decimal(225),
      credits: new Prisma.Decimal('0.75'),
    });
    vi.mocked(findActiveProject).mockResolvedValue(projectRecord());
    vi.mocked(findPipelineEntries).mockResolvedValue([
      entryRecord({ stage: 'Completed', call: completed }),
    ]);
    vi.mocked(findActiveExpertRate).mockResolvedValue({
      hourlyRate: new Prisma.Decimal(500),
      currency: 'EUR',
    });

    const project = await getProject(PROJECT_ID);

    expect(project.pipeline[0].call).toMatchObject({
      status: 'Completed',
      credits: 0.75,
      fee: { amount: 225, currency: 'EUR' },
    });
  });

  it('throws 404 "Project not found" for a missing project', async () => {
    setup({ project: null });

    await expect(complete()).rejects.toEqual(new NotFound('Project not found'));
  });

  it('throws 404 "Pipeline entry not found" for an entry not on this project', async () => {
    setup({ entry: null });

    await expect(complete()).rejects.toEqual(new NotFound('Pipeline entry not found'));
  });

  it('throws 422 "This project is closed" on a closed project', async () => {
    setup({ project: projectRecord({ status: 'Closed' }) });

    await expect(complete()).rejects.toEqual(new RuleBroken('This project is closed'));
    expect(updateCallCompletion).not.toHaveBeenCalled();
  });

  it('throws 422 for a closed project before checking that the entry has a call', async () => {
    setup({ project: projectRecord({ status: 'Closed' }), entry: entryRecord({ call: null }) });

    await expect(complete()).rejects.toBeInstanceOf(RuleBroken);
  });

  it('throws 404 "Call not found" for an entry with no call', async () => {
    setup({ entry: entryRecord({ call: null }) });

    await expect(complete()).rejects.toEqual(new NotFound('Call not found'));
  });

  it('throws 422 when the call is already Completed, which is final', async () => {
    setup({
      entry: entryRecord({ stage: 'Completed', call: callRecord({ status: 'Completed' }) }),
    });

    await expect(complete()).rejects.toEqual(
      new RuleBroken('The call is already completed, which is final'),
    );
    expect(updateCallCompletion).not.toHaveBeenCalled();
  });

  it('throws 422 for a Void call', async () => {
    setup({ entry: entryRecord({ stage: 'Rejected', call: callRecord({ status: 'Void' }) }) });

    await expect(complete()).rejects.toEqual(
      new RuleBroken('Only a Scheduled call can be completed. The call is Void'),
    );
    expect(updateCallCompletion).not.toHaveBeenCalled();
  });

  it('throws 404 "Expert not found" for a call booked before rates were locked when the expert was deleted', async () => {
    setup({
      entry: entryRecord({
        stage: 'Scheduled',
        call: callRecord({ status: 'Scheduled', plannedMinutes: 60 }),
      }),
      rate: null,
    });

    await expect(complete()).rejects.toEqual(new NotFound('Expert not found'));
    expect(updateCallCompletion).not.toHaveBeenCalled();
    expect(updatePipelineEntryStage).not.toHaveBeenCalled();
  });
});

describe('moveStage voids a booked call (TASK-025)', () => {
  function setup({
    project = projectRecord(),
    entry = entryRecord({ stage: 'Scheduled', call: callRecord({ status: 'Scheduled' }) }),
  }: {
    project?: ReturnType<typeof projectRecord>;
    entry?: ReturnType<typeof entryRecord>;
  } = {}) {
    vi.mocked(findActiveProject).mockResolvedValue(project);
    vi.mocked(lockPipelineEntry).mockResolvedValue(entry);
    vi.mocked(voidCall).mockResolvedValue(undefined);
  }

  it('sets a Scheduled call to Void when the expert is Rejected, in the same transaction', async () => {
    setup();
    echoStageUpdate(callRecord({ status: 'Void' }));

    const view = await moveStage(
      PROJECT_ID,
      ENTRY_ID,
      { stage: 'Rejected', reason: 'Client changed scope' },
      RA_ID,
    );

    expect(voidCall).toHaveBeenCalledWith(CALL_ID, TX);
    expect(view.stage).toBe('Rejected');
    expect(view.call).toMatchObject({ status: 'Void', credits: null, fee: null });
  });

  it('voids the call before updating the stage, so the response shows it as Void', async () => {
    setup();
    echoStageUpdate(callRecord({ status: 'Void' }));

    await moveStage(PROJECT_ID, ENTRY_ID, { stage: 'Rejected', reason: 'x' }, RA_ID);

    expect(vi.mocked(voidCall).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(updatePipelineEntryStage).mock.invocationCallOrder[0],
    );
  });

  it('sets a Scheduled call to Void when the expert is Withdrawn', async () => {
    setup();
    echoStageUpdate(callRecord({ status: 'Void' }));

    await moveStage(PROJECT_ID, ENTRY_ID, { stage: 'Withdrawn', reason: 'Not available' }, RA_ID);

    expect(voidCall).toHaveBeenCalledWith(CALL_ID, TX);
  });

  it('leaves a Completed call alone when a Completed expert is Withdrawn', async () => {
    const completed = callRecord({
      status: 'Completed',
      feeAmount: new Prisma.Decimal(225),
      currencySnapshot: 'EUR',
      credits: new Prisma.Decimal('0.75'),
    });
    setup({ entry: entryRecord({ stage: 'Completed', call: completed }) });
    echoStageUpdate(completed);

    const view = await moveStage(
      PROJECT_ID,
      ENTRY_ID,
      { stage: 'Withdrawn', reason: 'Left the firm' },
      RA_ID,
    );

    expect(voidCall).not.toHaveBeenCalled();
    expect(view.call).toMatchObject({
      status: 'Completed',
      credits: 0.75,
      fee: { amount: 225, currency: 'EUR' },
    });
  });

  it('does nothing to calls when an entry with no call is Rejected', async () => {
    setup({ entry: entryRecord({ stage: 'Selected', call: null }) });
    echoStageUpdate(null);

    await moveStage(PROJECT_ID, ENTRY_ID, { stage: 'Rejected', reason: 'x' }, RA_ID);

    expect(voidCall).not.toHaveBeenCalled();
  });

  it('does not void the call on a closed project: the move fails and the call stays Scheduled', async () => {
    setup({ project: projectRecord({ status: 'Closed' }) });

    await expect(
      moveStage(PROJECT_ID, ENTRY_ID, { stage: 'Rejected', reason: 'x' }, RA_ID),
    ).rejects.toEqual(new RuleBroken('This project is closed'));
    expect(voidCall).not.toHaveBeenCalled();
    expect(updatePipelineEntryStage).not.toHaveBeenCalled();
  });

  it('does not void the call when the move is not allowed (Completed is set by calls)', async () => {
    setup();

    await expect(
      moveStage(PROJECT_ID, ENTRY_ID, { stage: 'Completed' }, RA_ID),
    ).rejects.toBeInstanceOf(RuleBroken);
    expect(voidCall).not.toHaveBeenCalled();
  });

  it('fails the whole move if the stage update fails after voiding, so the transaction rolls back', async () => {
    setup();
    const err = new Error('write failed');
    vi.mocked(updatePipelineEntryStage).mockRejectedValue(err);

    await expect(
      moveStage(PROJECT_ID, ENTRY_ID, { stage: 'Rejected', reason: 'x' }, RA_ID),
    ).rejects.toBe(err);
    // Both writes ran on the one transaction client, so the void is undone too.
    expect(voidCall).toHaveBeenCalledWith(CALL_ID, TX);
    expect(vi.mocked(updatePipelineEntryStage).mock.calls[0][2]).toBe(TX);
  });

  it('after voiding, a booking that was over the budget fits', async () => {
    // Budget 10. The Scheduled 480-minute call (8 credits) blocked a second
    // 180-minute booking (3 credits). Once it is Void, the sum leaves it out.
    vi.mocked(lockActiveProject).mockResolvedValue(projectRecord());
    vi.mocked(lockPipelineEntry).mockResolvedValue(entryRecord({ stage: 'Selected' }));
    vi.mocked(hasCall).mockResolvedValue(false);
    vi.mocked(findActiveExpertRate).mockResolvedValue({
      hourlyRate: new Prisma.Decimal(300),
      currency: 'EUR',
    });
    vi.mocked(createCall).mockResolvedValue(callRecord({ plannedMinutes: 180 }));
    echoStageUpdate();
    const book = () =>
      bookCall(PROJECT_ID, ENTRY_ID, { startsAt: START, plannedMinutes: 180 }, RA_ID);

    vi.mocked(sumProjectCredits).mockResolvedValueOnce(8);
    await expect(book()).rejects.toBeInstanceOf(RuleBroken);

    vi.mocked(sumProjectCredits).mockResolvedValueOnce(0);
    await expect(book()).resolves.toMatchObject({ status: 'Scheduled' });
  });
});
