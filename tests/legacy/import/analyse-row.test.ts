import { describe, expect, it } from 'vitest';
import { analyseRecord } from '../../../scripts/legacy/import/rules/analyse-row.js';
import { stageRow, unusable } from '../../../scripts/legacy/import/rules/stage-row.js';
import { IMPORT_FILES } from '../../../src/types/legacy-import.types.js';
import type { ImportIssue, ImportRecord } from '../../../src/types/legacy-import.types.js';

const [CLIENTS, EXPERTS, PROJECTS] = IMPORT_FILES;

function expert(overrides: ImportRecord = {}): ImportRecord {
  return {
    expert_id: 'E-0001',
    name: 'José Pérez',
    email: 'jose.perez@example.com',
    phone: '+44 7700 900123',
    country: 'United Kingdom',
    bio: 'Head of Sales, 12 years in automotive.',
    hourly_rate: '450.00',
    currency: 'GBP',
    sectors: 'Automotive; Industrials',
    employment_history:
      '2019-03-04 to present: Head of Sales at BMW; 2015-01-01 to 2019-03-03: Analyst at Audi',
    terms_signed_date: '2024-05-01',
    conflict_check: 'passed',
    created_at: '2019-03-04T10:00:00Z',
    ...overrides,
  };
}

function client(overrides: ImportRecord = {}): ImportRecord {
  return {
    client_id: 'C-0001',
    name: 'Acme Capital',
    type: 'fund',
    contact_1_name: 'Jane Doe',
    contact_1_email: 'jane@acme.com',
    contact_1_phone: '+1 212 555 0100',
    contact_2_name: '',
    contact_2_email: '',
    contact_2_phone: '',
    contact_3_name: '',
    contact_3_email: '',
    contact_3_phone: '',
    created_at: '2019-03-04T10:00:00Z',
    ...overrides,
  };
}

function project(overrides: ImportRecord = {}): ImportRecord {
  return {
    project_id: 'P-0001',
    client_id: 'C-0001',
    main_contact: 'Jane Doe',
    owner: 'Sam Lee',
    owner_email: 'sam.lee@rolodesk.com',
    brief: 'Battery supply chain in Europe.',
    restricted_companies: '',
    call_budget: '10',
    status: 'Open',
    created_at: '2019-03-04T10:00:00Z',
    ...overrides,
  };
}

const rules = (issues: ImportIssue[]) =>
  issues.map(({ column, applied_rule }) => [column, applied_rule]);

// TASK-032: a row with no issues is clean, one with any issue needs a fix, and
// a row that can't be used at all stays failed.
describe('analyseRecord', () => {
  it.each([
    [CLIENTS, client()],
    [EXPERTS, expert()],
    [PROJECTS, project()],
  ])('marks a tidy $entity record clean with no issues', (importFile, record) => {
    expect(analyseRecord(importFile, record)).toMatchObject({ status: 'clean', issues: [] });
  });

  it.each([['a line of text'], [null], [['E-0001', 'José']], [42]])(
    'keeps a record that is not a set of values failed: %j',
    (record) => {
      const result = analyseRecord(EXPERTS, record);
      expect(result.status).toBe('failed');
      expect(result.issues).toEqual([
        expect.objectContaining({ column: null, applied_rule: 'record_unreadable', cleaned: null }),
      ]);
    },
  );

  it('keeps a record with no old CRM ID failed', () => {
    const result = analyseRecord(EXPERTS, expert({ expert_id: '  ' }));
    expect(result.status).toBe('failed');
    expect(rules(result.issues)).toEqual([['expert_id', 'stage_no_id']]);
  });

  it('keeps an expert with no email failed', () => {
    const result = analyseRecord(EXPERTS, expert({ email: '' }));
    expect(result.status).toBe('failed');
    expect(rules(result.issues)).toEqual([['email', 'stage_expert_no_email']]);
  });

  it('marks a row with only a certain fix needs_fix', () => {
    const result = analyseRecord(EXPERTS, expert({ country: 'U.K.' }));
    expect(result.status).toBe('needs_fix');
    expect(result.issues).toEqual([
      expect.objectContaining({
        column: 'country',
        raw: 'U.K.',
        cleaned: 'United Kingdom',
        applied_rule: 'picklist_spelling',
        certain: true,
      }),
    ]);
  });

  it.each([
    ['name', "The expert's name"],
    ['phone', "The expert's phone"],
    ['hourly_rate', 'The rate'],
    ['currency', 'The currency'],
  ])('writes a blank expert %s as required_blank with no fix', (column) => {
    const result = analyseRecord(EXPERTS, expert({ [column]: '' }));
    expect(result.status).toBe('needs_fix');
    expect(result.issues).toContainEqual(
      expect.objectContaining({
        column,
        applied_rule: 'required_blank',
        cleaned: null,
        certain: false,
      }),
    );
  });

  it('treats a value that is only whitespace as blank for the required checks', () => {
    const result = analyseRecord(EXPERTS, expert({ phone: '   ' }));
    expect(rules(result.issues)).toEqual([
      ['phone', 'whitespace'],
      ['phone', 'required_blank'],
    ]);
  });

  it('treats a null value as blank', () => {
    const result = analyseRecord(PROJECTS, { ...project(), call_budget: null });
    expect(rules(result.issues)).toEqual([['call_budget', 'required_blank']]);
  });

  it('writes a blank project call budget as required_blank', () => {
    const result = analyseRecord(PROJECTS, project({ call_budget: '' }));
    expect(result.status).toBe('needs_fix');
    expect(rules(result.issues)).toEqual([['call_budget', 'required_blank']]);
  });

  it.each([['contact_1_name'], ['contact_1_email'], ['contact_1_phone']])(
    'writes a blank %s as required_blank when the contact exists',
    (column) => {
      const result = analyseRecord(CLIENTS, client({ [column]: '' }));
      expect(result.status).toBe('needs_fix');
      expect(rules(result.issues)).toEqual([[column, 'required_blank']]);
    },
  );

  it('checks the second and third contacts only when they have a value', () => {
    const result = analyseRecord(CLIENTS, client({ contact_3_name: 'Raj Patel' }));
    expect(rules(result.issues)).toEqual([
      ['contact_3_email', 'required_blank'],
      ['contact_3_phone', 'required_blank'],
    ]);
  });

  it('checks contact emails and phones', () => {
    const result = analyseRecord(
      CLIENTS,
      client({ contact_1_email: 'jane@@acme.com', contact_1_phone: '+1 212 555 01OO' }),
    );
    expect(result.issues).toEqual([
      expect.objectContaining({
        column: 'contact_1_email',
        cleaned: 'jane@acme.com',
        applied_rule: 'email_invalid',
        certain: false,
      }),
      expect.objectContaining({
        column: 'contact_1_phone',
        cleaned: '+1 212 555 0100',
        applied_rule: 'phone_invalid',
        certain: false,
      }),
    ]);
  });

  it('checks the client type and project status picklists', () => {
    expect(rules(analyseRecord(CLIENTS, client({ type: 'PE' })).issues)).toEqual([
      ['type', 'picklist_spelling'],
    ]);
    expect(rules(analyseRecord(PROJECTS, project({ status: 'maybe' })).issues)).toEqual([
      ['status', 'picklist_unknown'],
    ]);
  });

  it('checks created_at on every entity', () => {
    for (const [importFile, record] of [
      [CLIENTS, client({ created_at: '2019-03-04 10:00:00' })],
      [EXPERTS, expert({ created_at: '2019-03-04 10:00:00 EST' })],
      [PROJECTS, project({ created_at: '2019-03-04T10:00:00-05:00' })],
    ] as const) {
      expect(analyseRecord(importFile, record).issues).toHaveLength(1);
      expect(analyseRecord(importFile, record).issues[0].column).toBe('created_at');
    }
  });

  it('checks every value of an expert', () => {
    const result = analyseRecord(
      EXPERTS,
      expert({
        name: 'JosÃ© PÃ©rez',
        email: 'jose at example.com',
        phone: '+44 77',
        hourly_rate: '£450',
        sectors: 'Auto',
        employment_history: 'Head of Sales @ BMW 2019-now',
        terms_signed_date: '4 Mar 2019',
      }),
    );
    expect(rules(result.issues)).toEqual([
      ['name', 'garbled_text'],
      ['email', 'email_invalid'],
      ['phone', 'phone_invalid'],
      ['hourly_rate', 'rate_format'],
      ['sectors', 'picklist_spelling'],
      ['employment_history', 'employment_format'],
      ['terms_signed_date', 'date_format'],
    ]);
  });

  it('chains issues on one column: whitespace, then the picklist spelling', () => {
    const result = analyseRecord(EXPERTS, expert({ country: ' U.K.' }));
    expect(
      result.issues.map(({ applied_rule, raw, cleaned }) => [applied_rule, raw, cleaned]),
    ).toEqual([
      ['whitespace', ' U.K.', 'U.K.'],
      ['picklist_spelling', 'U.K.', 'United Kingdom'],
    ]);
  });

  it.each([
    ['USA', '2019-03-04'],
    ['Canada', '2019-03-04'],
    ['U.K.', '2019-04-03'],
  ])('reads an ambiguous terms date by the country %s', (country, cleaned) => {
    const result = analyseRecord(EXPERTS, expert({ country, terms_signed_date: '03/04/2019' }));
    expect(result.issues).toContainEqual(
      expect.objectContaining({
        column: 'terms_signed_date',
        cleaned,
        applied_rule: 'date_ambiguous',
        certain: false,
      }),
    );
  });

  it('checks the rate against the row currency', () => {
    const result = analyseRecord(EXPERTS, expert({ hourly_rate: '$450', currency: 'GBP' }));
    expect(result.issues).toEqual([
      expect.objectContaining({ column: 'hourly_rate', applied_rule: 'rate_other_currency' }),
    ]);
  });

  it('writes an expert with no readable sector as sectors_none', () => {
    const result = analyseRecord(EXPERTS, expert({ sectors: '' }));
    expect(rules(result.issues)).toEqual([['sectors', 'sectors_none']]);
  });

  it('gives the same issues every time', () => {
    const record = expert({ name: ' JosÃ©', country: 'USA', terms_signed_date: '03/04/2019' });
    expect(analyseRecord(EXPERTS, record)).toEqual(analyseRecord(EXPERTS, record));
  });
});

// The failure checks moved to unusable, and staging behaves as before.
describe('unusable and stageRow', () => {
  it('has no failures for a usable record', () => {
    expect(unusable(EXPERTS, expert())).toEqual([]);
  });

  it('lists every reason a record can not be used', () => {
    expect(
      unusable(EXPERTS, expert({ expert_id: '', email: '' })).map((one) => one.applied_rule),
    ).toEqual(['stage_no_id', 'stage_expert_no_email']);
  });

  it('does not need an email for a client', () => {
    expect(unusable(CLIENTS, client())).toEqual([]);
  });

  it('stages a usable line and fails an unusable one', () => {
    expect(stageRow(EXPERTS, { line: 2, values: expert() })).toMatchObject({
      legacyId: 'E-0001',
      status: 'staged',
      issues: [],
    });
    expect(stageRow(EXPERTS, { line: 3, values: expert({ email: '' }) })).toMatchObject({
      status: 'failed',
      issues: [expect.objectContaining({ applied_rule: 'stage_expert_no_email' })],
    });
  });
});
