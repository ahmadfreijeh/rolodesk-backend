import type { ImportRow } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findCloseNames,
  findKnownCompanyNames,
} from '../../../scripts/legacy/import/repositories/companies.repository.js';
import {
  findRows,
  updateRow,
} from '../../../scripts/legacy/import/repositories/import-rows.repository.js';
import { findUsers } from '../../../scripts/legacy/import/repositories/users.repository.js';
import { COMPANY_SIMILARITY } from '../../../scripts/legacy/import/rules/companies.js';
import { analyseRows } from '../../../scripts/legacy/import/services/analyse.service.js';
import type { ImportEntity } from '../../../src/types/legacy-import.types.js';
import { ROLES } from '../../../src/types/roles.types.js';

vi.mock('../../../scripts/legacy/import/repositories/import-rows.repository.js');
vi.mock('../../../scripts/legacy/import/repositories/companies.repository.js');
vi.mock('../../../scripts/legacy/import/repositories/users.repository.js');

const CLEAN_PROJECT = {
  project_id: 'P-0001',
  client_id: 'C-1',
  main_contact: 'Ann Lee',
  owner: 'Pat Moe',
  owner_email: 'pm@firm.com',
  call_budget: '10',
  status: 'Open',
  restricted_companies: '',
  created_at: '2019-03-04T10:00:00Z',
};

const CLIENT = {
  client_id: 'C-1',
  type: 'consulting',
  contact_1_name: 'Ann Lee',
  contact_1_email: 'ann@client.com',
  contact_1_phone: '+44 20 7946 0001',
  created_at: '2019-03-04T10:00:00Z',
};

const EXPERT = {
  expert_id: 'E-1',
  name: 'Ann Lee',
  email: 'ann@x.com',
  phone: '+44 20 7946 0001',
  hourly_rate: '100',
  currency: 'EUR',
  employment_history: '',
  created_at: '2019-03-04T10:00:00Z',
};

function row(id: string, overrides: Partial<ImportRow> = {}): ImportRow {
  return {
    id,
    entity: 'project',
    file: 'projects.csv',
    line: 2,
    legacyId: 'P-0001',
    raw: CLEAN_PROJECT,
    cleaned: null,
    status: 'staged',
    issues: [],
    attempts: 1,
    ...overrides,
  } as unknown as ImportRow;
}

const CLIENT_ROW = row('client-1', {
  entity: 'client',
  file: 'clients.csv',
  legacyId: 'C-1',
  raw: CLIENT,
});

function expertRow(id: string, legacyId: string, overrides: Partial<ImportRow> = {}): ImportRow {
  return row(id, {
    entity: 'expert',
    file: 'experts.csv',
    legacyId,
    raw: { ...EXPERT, expert_id: legacyId },
    ...overrides,
  });
}

// Projects get the client C-1 unless clients are given.
function useRows(rows: Partial<Record<ImportEntity, ImportRow[]>>): void {
  const all = { client: [CLIENT_ROW], ...rows };
  vi.mocked(findRows).mockImplementation(async (entity) => all[entity] ?? []);
}

function savedIssues(id: string) {
  return vi.mocked(updateRow).mock.calls.find(([rowId]) => rowId === id)?.[1];
}

// TASK-032: which rows analyse picks, what it reads, the order and --dry-run.
describe('analyseRows', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(updateRow).mockResolvedValue(undefined);
    vi.mocked(findKnownCompanyNames).mockResolvedValue([]);
    vi.mocked(findCloseNames).mockResolvedValue([]);
    vi.mocked(findUsers).mockResolvedValue([
      { email: 'pm@firm.com', name: 'Pat Moe', role: ROLES.PM },
    ]);
  });

  it('analyses and saves only staged, clean, needs_fix and failed rows', async () => {
    useRows({
      project: (['staged', 'clean', 'needs_fix', 'approved', 'imported', 'merged'] as const).map(
        (status, at) => row(status, { status, legacyId: `P-000${at + 1}` }),
      ),
    });
    const summaries = await analyseRows({ entity: 'project' });
    expect(
      vi
        .mocked(updateRow)
        .mock.calls.map(([id]) => id)
        .toSorted(),
    ).toEqual(['clean', 'needs_fix', 'staged']);
    expect(summaries.find(({ entity }) => entity === 'project')?.rows).toBe(3);
  });

  it('runs clients, then experts, then projects', async () => {
    useRows({});
    const summaries = await analyseRows({});
    expect(vi.mocked(findRows).mock.calls.map(([entity]) => entity)).toEqual([
      'client',
      'expert',
      'project',
    ]);
    expect(summaries.map(({ entity }) => entity)).toEqual(['client', 'expert', 'project']);
  });

  it('runs only the entity asked for', async () => {
    useRows({});
    await analyseRows({ entity: 'expert' });
    expect(vi.mocked(findRows).mock.calls.map(([entity]) => entity)).toEqual(['expert']);
  });

  it('skips a failed row with no cleaned record and retries one that has it', async () => {
    useRows({
      project: [
        row('failed-raw', { status: 'failed', raw: { ...CLEAN_PROJECT, project_id: '' } }),
        row('failed-cleaned', {
          status: 'failed',
          raw: { ...CLEAN_PROJECT, project_id: '' },
          cleaned: CLEAN_PROJECT,
        }),
      ],
    });
    const [summary] = await analyseRows({ entity: 'project' });
    expect(summary.rows).toBe(1);
    expect(updateRow).toHaveBeenCalledTimes(1);
    expect(updateRow).toHaveBeenCalledWith('failed-cleaned', { status: 'clean', issues: [] });
  });

  it('reads cleaned when it is set, otherwise raw', async () => {
    useRows({
      project: [
        row('raw', { raw: { ...CLEAN_PROJECT, status: 'active' } }),
        row('cleaned', { raw: { ...CLEAN_PROJECT, status: 'active' }, cleaned: CLEAN_PROJECT }),
      ],
    });
    await analyseRows({ entity: 'project' });
    expect(updateRow).toHaveBeenCalledWith('raw', {
      status: 'needs_fix',
      issues: [expect.objectContaining({ column: 'status', applied_rule: 'picklist_spelling' })],
    });
    expect(updateRow).toHaveBeenCalledWith('cleaned', { status: 'clean', issues: [] });
  });

  it('replaces the issues of a row analysed before', async () => {
    useRows({
      project: [
        row('again', {
          status: 'needs_fix',
          issues: [{ applied_rule: 'old_rule' }] as unknown as ImportRow['issues'],
        }),
      ],
    });
    await analyseRows({ entity: 'project' });
    expect(updateRow).toHaveBeenCalledWith('again', { status: 'clean', issues: [] });
  });

  it('keeps a retried row failed when its cleaned record is still unusable', async () => {
    useRows({
      expert: [
        row('no-email', {
          entity: 'expert',
          status: 'failed',
          raw: { expert_id: 'E-1' },
          cleaned: { expert_id: 'E-1', email: '' },
        }),
      ],
    });
    await analyseRows({ entity: 'expert' });
    expect(updateRow).toHaveBeenCalledWith('no-email', {
      status: 'failed',
      issues: [expect.objectContaining({ applied_rule: 'stage_expert_no_email' })],
    });
  });

  it('counts rows by status and issues by rule', async () => {
    useRows({
      project: [
        row('a'),
        row('b', { raw: { ...CLEAN_PROJECT, call_budget: '', status: 'active' } }),
        row('c', { raw: { ...CLEAN_PROJECT, status: 'Done' } }),
      ],
    });
    const [summary] = await analyseRows({ entity: 'project' });
    expect(summary).toEqual({
      entity: 'project',
      rows: 3,
      byStatus: { clean: 1, needs_fix: 2 },
      byIssue: { required_blank: 1, picklist_spelling: 2 },
      newPms: [],
    });
  });

  it('saves nothing on a dry run but still counts', async () => {
    useRows({ project: [row('a'), row('b', { raw: { ...CLEAN_PROJECT, call_budget: '' } })] });
    const [summary] = await analyseRows({ entity: 'project', dryRun: true });
    expect(updateRow).not.toHaveBeenCalled();
    expect(summary.byStatus).toEqual({ clean: 1, needs_fix: 1 });
    expect(summary.byIssue).toEqual({ required_blank: 1 });
  });

  it('gives the same result on a second run', async () => {
    useRows({ project: [row('b', { raw: { ...CLEAN_PROJECT, status: 'active' } })] });
    await analyseRows({ entity: 'project' });
    await analyseRows({ entity: 'project' });
    const [first, second] = vi.mocked(updateRow).mock.calls;
    expect(second).toEqual(first);
  });
});

// TASK-033: matching across rows and existing records, with the repositories
// mocked.
describe('analyseRows matching', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(updateRow).mockResolvedValue(undefined);
    vi.mocked(findKnownCompanyNames).mockResolvedValue([]);
    vi.mocked(findCloseNames).mockResolvedValue([]);
    vi.mocked(findUsers).mockResolvedValue([
      { email: 'pm@firm.com', name: 'Pat Moe', role: ROLES.PM },
    ]);
  });

  it('lists the new PM users in the project summary, once per email in any case', async () => {
    useRows({
      project: [
        row('p1', {
          legacyId: 'P-1',
          raw: { ...CLEAN_PROJECT, owner: 'Nia New', owner_email: 'nia@new.com' },
        }),
        row('p2', {
          legacyId: 'P-2',
          raw: { ...CLEAN_PROJECT, owner: 'Nia New', owner_email: 'nia@new.com' },
        }),
        row('p3', { legacyId: 'P-3' }),
      ],
    });
    const [summary] = await analyseRows({ entity: 'project' });
    expect(summary.newPms).toEqual([{ name: 'Nia New', email: 'nia@new.com' }]);
    expect(summary.byStatus).toEqual({ clean: 3 });
  });

  it('gives no newPms on the other entities', async () => {
    useRows({});
    const summaries = await analyseRows({});
    expect(summaries.find(({ entity }) => entity === 'expert')).not.toHaveProperty('newPms');
    expect(summaries.find(({ entity }) => entity === 'client')).not.toHaveProperty('newPms');
  });

  it('matches company names across experts and projects', async () => {
    useRows({
      expert: [
        expertRow('e1', 'E-1', {
          raw: { ...EXPERT, employment_history: '2019-03-04 to present: Analyst at Pfizer' },
        }),
      ],
      project: [row('p1', { raw: { ...CLEAN_PROJECT, restricted_companies: 'pfizer' } })],
    });
    await analyseRows({});
    expect(savedIssues('p1')).toEqual({
      status: 'needs_fix',
      issues: [
        expect.objectContaining({
          column: 'restricted_companies',
          raw: 'pfizer',
          cleaned: 'Pfizer',
          applied_rule: 'company_case',
          certain: true,
        }),
      ],
    });
    expect(findCloseNames).toHaveBeenCalledWith(
      expect.arrayContaining(['Pfizer', 'pfizer']),
      expect.any(Array),
      COMPANY_SIMILARITY,
    );
  });

  it('matches a company name to a known company', async () => {
    vi.mocked(findKnownCompanyNames).mockResolvedValue([
      { companyId: 1, company: 'Siemens', name: 'Siemens', alias: false },
    ]);
    useRows({
      project: [row('p1', { raw: { ...CLEAN_PROJECT, restricted_companies: 'Siemens AG' } })],
    });
    await analyseRows({ entity: 'project' });
    expect(savedIssues('p1')?.issues).toEqual([
      expect.objectContaining({ applied_rule: 'company_legal', cleaned: 'Siemens', certain: true }),
    ]);
  });

  it('keeps a row clean when its company names match exactly or are new', async () => {
    vi.mocked(findKnownCompanyNames).mockResolvedValue([
      { companyId: 1, company: 'Siemens', name: 'Siemens', alias: false },
    ]);
    useRows({
      project: [
        row('p1', { raw: { ...CLEAN_PROJECT, restricted_companies: 'Siemens; Unilever' } }),
      ],
    });
    await analyseRows({ entity: 'project' });
    expect(updateRow).toHaveBeenCalledWith('p1', { status: 'clean', issues: [] });
  });

  it('flags a duplicate expert on the later row, pointing at the earlier row', async () => {
    useRows({
      expert: [
        expertRow('later', 'E-2', {
          raw: { ...EXPERT, expert_id: 'E-2', name: 'Bob Ray', phone: '+44 20 7946 0002' },
        }),
        expertRow('earlier', 'E-1'),
      ],
    });
    await analyseRows({ entity: 'expert' });
    expect(savedIssues('later')?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          applied_rule: 'duplicate_email',
          cleaned: 'earlier',
          certain: false,
        }),
      ]),
    );
    expect(savedIssues('earlier')?.issues ?? []).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ applied_rule: 'duplicate_email' })]),
    );
  });

  it('matches against an earlier row this run does not save, such as an imported one', async () => {
    useRows({
      expert: [expertRow('old', 'E-1', { status: 'imported' }), expertRow('new', 'E-2')],
    });
    await analyseRows({ entity: 'expert' });
    expect(updateRow).not.toHaveBeenCalledWith('old', expect.anything());
    expect(savedIssues('new')?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ applied_rule: 'duplicate_email', cleaned: 'old' }),
      ]),
    );
  });

  it('does not match against a failed row', async () => {
    useRows({
      expert: [expertRow('failed', 'E-1', { status: 'failed' }), expertRow('new', 'E-2')],
    });
    await analyseRows({ entity: 'expert' });
    const rules = (savedIssues('new')?.issues ?? []).map(({ applied_rule }) => applied_rule);
    expect(rules.filter((rule) => rule.startsWith('duplicate_'))).toEqual([]);
  });

  it('gives missing_client when the client row is failed or not staged', async () => {
    useRows({
      client: [
        row('client-1', { entity: 'client', legacyId: 'C-1', raw: CLIENT, status: 'failed' }),
      ],
      project: [
        row('p1'),
        row('p2', { legacyId: 'P-2', raw: { ...CLEAN_PROJECT, client_id: 'C-9' } }),
      ],
    });
    await analyseRows({ entity: 'project' });
    for (const id of ['p1', 'p2']) {
      expect(savedIssues(id)).toEqual({
        status: 'needs_fix',
        issues: [expect.objectContaining({ applied_rule: 'missing_client', cleaned: null })],
      });
    }
  });

  it('checks the main contact against the client row after the value rules', async () => {
    useRows({
      client: [
        row('client-1', {
          entity: 'client',
          legacyId: 'C-1',
          raw: { ...CLIENT, contact_1_name: '  Ann   Lee ' },
        }),
      ],
      project: [row('p1', { raw: { ...CLEAN_PROJECT, main_contact: 'Ann Lee' } })],
    });
    await analyseRows({ entity: 'project' });
    expect(updateRow).toHaveBeenCalledWith('p1', { status: 'clean', issues: [] });
  });

  it('flags an owner email close to a PM user', async () => {
    useRows({ project: [row('p1', { raw: { ...CLEAN_PROJECT, owner_email: 'pm@frim.com' } })] });
    const [summary] = await analyseRows({ entity: 'project' });
    expect(savedIssues('p1')?.issues).toEqual([
      expect.objectContaining({
        applied_rule: 'owner_email_close',
        cleaned: 'pm@firm.com',
        certain: false,
      }),
    ]);
    expect(summary.newPms).toEqual([]);
  });
});
