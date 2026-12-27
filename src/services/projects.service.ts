import { Conflict, NotFound, RuleBroken } from '../errors/index.js';
import { billableMinutes, creditsFor, feeFor } from '../lib/billing.js';
import {
  createCall,
  hasCall,
  sumCreditsByProject,
  sumProjectCredits,
  updateCallCompletion,
  voidCall,
} from '../repositories/calls.repository.js';
import {
  createPipelineEntry,
  findPipelineEntries,
  isExpertOnProject,
  lockPipelineEntry,
  updatePipelineEntryStage,
} from '../repositories/pipeline-entries.repository.js';
import { inTransaction } from '../repositories/prisma.js';
import {
  findActiveProject,
  findProjects,
  lockActiveProject,
} from '../repositories/projects.repository.js';
import type { Db } from '../types/db.types.js';
import type { Page } from '../types/paging.types.js';
import {
  CallStatus,
  FINAL_STAGES,
  MANUAL_STAGE_ORDER,
  PipelineStage,
  ProjectStatus,
} from '../types/projects.types.js';
import type {
  AddPipelineEntryInput,
  BookCallInput,
  CallRecord,
  CompleteCallInput,
  CallView,
  ListProjectsQuery,
  MoveStageInput,
  PipelineEntryRecord,
  PipelineEntryView,
  ProjectDetailsView,
  ProjectRecord,
  ProjectView,
} from '../types/projects.types.js';
import { COMPLIANCE_STATUSES } from '../types/experts.types.js';
import {
  complianceStatus,
  currentCompanyIds,
  getExpertRate,
  getExpertTimeZone,
} from './experts.service.js';

export function toProjectView(project: ProjectRecord, creditsUsed: number): ProjectView {
  const callBudgetCredits = project.callBudgetCredits.toNumber();
  return {
    id: project.id,
    account: project.account,
    mainContact: project.mainContact,
    owner: project.owner,
    brief: project.brief,
    callBudgetCredits,
    creditsUsed,
    overBudget: creditsUsed > callBudgetCredits,
    status: project.status,
    restrictedCompanies: project.restrictedCompanies.map((link) => link.company),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

export function assertProjectOpen(project: { status: ProjectStatus }): void {
  if (project.status === ProjectStatus.Closed) {
    throw new RuleBroken('This project is closed');
  }
}

export async function listProjects({
  status,
  page,
  pageSize,
}: ListProjectsQuery): Promise<Page<ProjectView>> {
  const { items, total } = await findProjects({
    status,
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  const credits = await sumCreditsByProject(items.map((project) => project.id));
  return {
    items: items.map((project) => toProjectView(project, credits.get(project.id) ?? 0)),
    page,
    pageSize,
    total,
  };
}

async function loadProject(id: string, db?: Db): Promise<ProjectRecord> {
  const project = await findActiveProject(id, db);
  if (!project) {
    throw new NotFound('Project not found');
  }
  return project;
}

export function toCallView(call: CallRecord): CallView {
  return {
    id: call.id,
    status: call.status,
    startsAt: call.startsAt,
    plannedMinutes: call.plannedMinutes,
    actualMinutes: call.actualMinutes,
    billableMinutes: call.billableMinutes,
    credits: call.credits?.toNumber() ?? null,
    fee:
      call.feeAmount && call.currencySnapshot
        ? { amount: call.feeAmount.toNumber(), currency: call.currencySnapshot }
        : null,
    bookedBy: call.bookedBy,
    completedBy: call.completedBy,
    completedAt: call.completedAt,
  };
}

export function toPipelineEntryView(entry: PipelineEntryRecord): PipelineEntryView {
  return {
    id: entry.id,
    expert: {
      id: entry.expert.id,
      name: entry.expert.name,
      // Falls back to the profile when none was known as the expert was added.
      timeZone: entry.timeZoneSnapshot ?? entry.expert.timeZone,
      complianceStatus: complianceStatus(entry.expert),
    },
    stage: entry.stage,
    reason: entry.reason,
    movedAt: entry.updatedAt,
    call: entry.call ? toCallView(entry.call) : null,
  };
}

export async function getProject(id: string): Promise<ProjectDetailsView> {
  const project = await loadProject(id);
  const [entries, creditsUsed] = await Promise.all([
    findPipelineEntries(id),
    sumProjectCredits(id),
  ]);
  return { ...toProjectView(project, creditsUsed), pipeline: entries.map(toPipelineEntryView) };
}

export async function assertNoRestrictedEmployer(
  project: Pick<ProjectRecord, 'restrictedCompanies'>,
  expertId: string,
  db?: Db,
): Promise<void> {
  const current = await currentCompanyIds(expertId, db);
  const restricted = project.restrictedCompanies.find((link) => current.includes(link.companyId));
  if (restricted) {
    throw new RuleBroken(
      `The expert currently works at ${restricted.company.name}, a restricted company on this project`,
    );
  }
}

export async function addPipelineEntry(
  projectId: string,
  { expertId }: AddPipelineEntryInput,
  userId: string,
): Promise<PipelineEntryView> {
  return inTransaction(async (db) => {
    const project = await loadProject(projectId, db);
    assertProjectOpen(project);
    const timeZoneSnapshot = await getExpertTimeZone(expertId, db);
    if (await isExpertOnProject(projectId, expertId, db)) {
      throw new Conflict('The expert is already on this project');
    }
    await assertNoRestrictedEmployer(project, expertId, db);
    const entry = await createPipelineEntry(
      {
        projectId,
        expertId,
        stage: PipelineStage.Sourced,
        timeZoneSnapshot,
        createdById: userId,
        updatedById: userId,
      },
      db,
    );
    if (!entry) {
      throw new Conflict('The expert is already on this project');
    }
    return toPipelineEntryView(entry);
  });
}

// One stage forward up to Selected, or out to Rejected or Withdrawn (PRD 02).
function assertMoveAllowed(from: PipelineStage, to: PipelineStage): void {
  if (FINAL_STAGES.includes(from)) {
    throw new RuleBroken(`The expert is ${from}, which is final`);
  }
  if (FINAL_STAGES.includes(to)) {
    return;
  }
  if (to === PipelineStage.Scheduled || to === PipelineStage.Completed) {
    throw new RuleBroken(`${to} is set by calls, not by hand`);
  }
  const index = MANUAL_STAGE_ORDER.indexOf(from);
  const next = index === -1 ? undefined : MANUAL_STAGE_ORDER[index + 1];
  if (next === undefined) {
    throw new RuleBroken(`The expert can't be moved by hand from ${from}`);
  }
  if (to !== next) {
    throw new RuleBroken(
      `The expert can only move forward one stage at a time: from ${from} to ${next}`,
    );
  }
}

// Moving out voids a Scheduled call. A Completed call isn't touched (PRD 04).
export async function moveStage(
  projectId: string,
  entryId: string,
  { stage, reason }: MoveStageInput,
  userId: string,
): Promise<PipelineEntryView> {
  return inTransaction(async (db) => {
    const project = await loadProject(projectId, db);
    const entry = await lockPipelineEntry(entryId, projectId, db);
    if (!entry) {
      throw new NotFound('Pipeline entry not found');
    }
    assertProjectOpen(project);
    assertMoveAllowed(entry.stage, stage);
    if (stage === PipelineStage.Proposed) {
      if (complianceStatus(entry.expert) !== COMPLIANCE_STATUSES.complete) {
        throw new RuleBroken(
          "The expert's compliance isn't complete: terms must be signed within the last 12 months and the conflict check passed",
        );
      }
      await assertNoRestrictedEmployer(project, entry.expertId, db);
    }
    if (FINAL_STAGES.includes(stage) && entry.call?.status === CallStatus.Scheduled) {
      await voidCall(entry.call.id, db);
    }
    const updated = await updatePipelineEntryStage(
      entryId,
      { stage, reason: reason ?? null, updatedById: userId },
      db,
    );
    return toPipelineEntryView(updated);
  });
}

// Locks the project, then the entry, so two bookings can't both fit under the budget.
export async function bookCall(
  projectId: string,
  entryId: string,
  { startsAt, plannedMinutes }: BookCallInput,
  userId: string,
): Promise<CallView> {
  return inTransaction(async (db) => {
    const project = await lockActiveProject(projectId, db);
    if (!project) {
      throw new NotFound('Project not found');
    }
    const entry = await lockPipelineEntry(entryId, projectId, db);
    if (!entry) {
      throw new NotFound('Pipeline entry not found');
    }
    assertProjectOpen(project);
    // Checked before the stage: once booked, the entry is at Scheduled.
    if (await hasCall(entryId, db)) {
      throw new Conflict('The expert already has a call on this project');
    }
    if (entry.stage !== PipelineStage.Selected) {
      throw new RuleBroken(
        `A call can only be booked for a Selected expert. The expert is ${entry.stage}`,
      );
    }
    const used = await sumProjectCredits(projectId, db);
    const billable = billableMinutes(plannedMinutes);
    const total = used + creditsFor(billable);
    const budget = project.callBudgetCredits.toNumber();
    if (total > budget) {
      throw new RuleBroken(
        `This call would take the project over its call budget: ${total} of ${budget} credits`,
      );
    }
    const { hourlyRate, currency } = await getExpertRate(entry.expertId, db);
    const call = await createCall(
      {
        pipelineEntryId: entryId,
        startsAt,
        plannedMinutes,
        status: CallStatus.Scheduled,
        billableMinutes: billable,
        rateSnapshot: hourlyRate,
        currencySnapshot: currency,
        feeAmount: feeFor(hourlyRate, billable, currency),
        credits: creditsFor(billable),
        bookedById: userId,
      },
      db,
    );
    if (!call) {
      throw new Conflict('The expert already has a call on this project');
    }
    await updatePipelineEntryStage(
      entryId,
      { stage: PipelineStage.Scheduled, reason: null, updatedById: userId },
      db,
    );
    return toCallView(call);
  });
}

// Uses the rate locked at booking, and works out fee and credits again from the actual length (PRD 04).
export async function completeCall(
  projectId: string,
  entryId: string,
  { actualMinutes }: CompleteCallInput,
  userId: string,
): Promise<CallView> {
  return inTransaction(async (db) => {
    const project = await loadProject(projectId, db);
    const entry = await lockPipelineEntry(entryId, projectId, db);
    if (!entry) {
      throw new NotFound('Pipeline entry not found');
    }
    assertProjectOpen(project);
    const { call } = entry;
    if (!call) {
      throw new NotFound('Call not found');
    }
    if (call.status === CallStatus.Completed) {
      throw new RuleBroken('The call is already completed, which is final');
    }
    if (call.status !== CallStatus.Scheduled) {
      throw new RuleBroken(`Only a Scheduled call can be completed. The call is ${call.status}`);
    }
    // Calls booked before the rate was locked at booking have no snapshot yet.
    const { hourlyRate, currency } =
      call.rateSnapshot && call.currencySnapshot
        ? { hourlyRate: call.rateSnapshot, currency: call.currencySnapshot }
        : await getExpertRate(entry.expertId, db);
    const billable = billableMinutes(actualMinutes);
    const completed = await updateCallCompletion(
      call.id,
      {
        status: CallStatus.Completed,
        actualMinutes,
        billableMinutes: billable,
        rateSnapshot: hourlyRate,
        currencySnapshot: currency,
        feeAmount: feeFor(hourlyRate, billable, currency),
        credits: creditsFor(billable),
        completedById: userId,
        completedAt: new Date(),
      },
      db,
    );
    await updatePipelineEntryStage(
      entryId,
      { stage: PipelineStage.Completed, reason: null, updatedById: userId },
      db,
    );
    return toCallView(completed);
  });
}
