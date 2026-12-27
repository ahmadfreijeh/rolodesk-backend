import { describe, expect, it } from 'vitest';
import {
  checkClient,
  checkMainContact,
  checkOwner,
  closeEmails,
  ownerIndex,
} from '../../../scripts/legacy/import/rules/project-links.js';
import type { ImportUser, MatchRow } from '../../../src/types/legacy-import.types.js';
import { ROLES } from '../../../src/types/roles.types.js';

const CLIENT = {
  client_id: 'C-1',
  contact_1_name: 'José García',
  contact_2_name: 'Ann Lee',
  contact_3_name: '',
};

const USERS: ImportUser[] = [
  { email: 'pm@firm.com', name: 'Pat Moe', role: ROLES.PM },
  { email: 'ra@firm.com', name: 'Rae Ash', role: ROLES.RA },
];

function project(legacyId: string, owner_email: string, owner = 'Owner'): MatchRow {
  return {
    id: legacyId,
    legacyId,
    values: { project_id: legacyId, owner_email, owner },
    picked: true,
  };
}

// The owner check of each project, built against the users and every project.
function owners(projects: MatchRow[], users: ImportUser[] = USERS) {
  const index = ownerIndex(users, projects);
  return projects.map(({ values }) => checkOwner(values, index));
}

// TASK-033: each project's client, main contact and owning PM.
describe('checkClient', () => {
  it('finds a staged client', () => {
    const clients = new Map([['C-1', CLIENT]]);
    expect(checkClient({ client_id: 'C-1' }, clients)).toEqual({ client: CLIENT, issues: [] });
  });

  it('gives missing_client, with no fix, when no staged client has the ID', () => {
    const { client, issues } = checkClient({ client_id: 'C-9' }, new Map([['C-1', CLIENT]]));
    expect(client).toBeNull();
    expect(issues).toEqual([
      expect.objectContaining({
        column: 'client_id',
        raw: 'C-9',
        applied_rule: 'missing_client',
        cleaned: null,
        certain: false,
      }),
    ]);
  });
});

describe('checkMainContact', () => {
  it('has no issue for one of the client contacts as written', () => {
    expect(checkMainContact({ main_contact: 'Ann Lee' }, CLIENT)).toEqual([]);
  });

  it('matches a contact written without accents or in another case, certain', () => {
    expect(checkMainContact({ main_contact: 'jose garcia' }, CLIENT)).toEqual([
      expect.objectContaining({
        column: 'main_contact',
        raw: 'jose garcia',
        applied_rule: 'contact_name',
        cleaned: 'José García',
        certain: true,
      }),
    ]);
  });

  it('guesses a contact one letter off', () => {
    expect(checkMainContact({ main_contact: 'Jose Garcai' }, CLIENT)).toEqual([
      expect.objectContaining({
        applied_rule: 'contact_spelling',
        cleaned: 'José García',
        certain: false,
      }),
    ]);
  });

  it('does not guess a contact more than one letter off', () => {
    expect(checkMainContact({ main_contact: 'Anne Leigh' }, CLIENT)).toEqual([
      expect.objectContaining({ applied_rule: 'contact_unknown', cleaned: null }),
    ]);
  });

  it('gives contact_unknown, with no fix, for a name that is not a contact', () => {
    expect(checkMainContact({ main_contact: 'Someone Else' }, CLIENT)).toEqual([
      expect.objectContaining({
        column: 'main_contact',
        raw: 'Someone Else',
        applied_rule: 'contact_unknown',
        cleaned: null,
        certain: false,
      }),
    ]);
  });
});

describe('closeEmails', () => {
  it.each([
    ['pm@firm.com', 'pn@firm.com'],
    ['pm@firm.com', 'pm@frim.com'],
    ['pm@firm.com', 'pm@other.org'],
  ])('finds %j and %j close', (a, b) => {
    expect(closeEmails(a, b)).toBe(true);
  });

  it('does not find two different people close', () => {
    expect(closeEmails('anna@firm.com', 'otto@firm.com')).toBe(false);
  });
});

describe('checkOwner', () => {
  it('matches a PM user, certain, with no issue', () => {
    expect(owners([project('P-1', 'pm@firm.com')])).toEqual([{ issues: [], newPm: null }]);
  });

  it('gives owner_email_case when a PM user email differs only in case', () => {
    const [result] = owners([project('P-1', 'PM@Firm.com')]);
    expect(result.newPm).toBeNull();
    expect(result.issues).toEqual([
      expect.objectContaining({
        column: 'owner_email',
        raw: 'PM@Firm.com',
        applied_rule: 'owner_email_case',
        cleaned: 'pm@firm.com',
        certain: true,
      }),
    ]);
  });

  it('gives owner_not_pm, with no fix, for a user who is not a PM', () => {
    const [result] = owners([project('P-1', 'ra@firm.com')]);
    expect(result.newPm).toBeNull();
    expect(result.issues).toEqual([
      expect.objectContaining({ applied_rule: 'owner_not_pm', cleaned: null, certain: false }),
    ]);
  });

  it.each([['pn@firm.com'], ['pm@other.com']])(
    'guesses owner_email_close for %j against a PM user',
    (email) => {
      const [result] = owners([project('P-1', email)]);
      expect(result.newPm).toBeNull();
      expect(result.issues).toEqual([
        expect.objectContaining({
          applied_rule: 'owner_email_close',
          cleaned: 'pm@firm.com',
          certain: false,
        }),
      ]);
    },
  );

  it('does not suggest a user who is not a PM', () => {
    const [result] = owners([project('P-1', 'ra@other.com', 'Rae')]);
    expect(result.issues).toEqual([]);
    expect(result.newPm).toEqual({ name: 'Rae', email: 'ra@other.com' });
  });

  it('suggests the file email used on more projects', () => {
    const results = owners([
      project('P-1', 'anan@firm.com'),
      project('P-2', 'anna@firm.com', 'Anna'),
      project('P-3', 'anna@firm.com', 'Anna'),
    ]);
    expect(results[0].issues).toEqual([
      expect.objectContaining({
        applied_rule: 'owner_email_close',
        cleaned: 'anna@firm.com',
        certain: false,
      }),
    ]);
    expect(results[0].newPm).toBeNull();
    expect(results[1]).toEqual({ issues: [], newPm: { name: 'Anna', email: 'anna@firm.com' } });
  });

  it('on a tie, flags the email seen later, suggesting the one seen first', () => {
    const results = owners([project('P-1', 'anna@firm.com'), project('P-2', 'anna@other.com')]);
    expect(results[0].issues).toEqual([]);
    expect(results[1].issues).toEqual([
      expect.objectContaining({ applied_rule: 'owner_email_close', cleaned: 'anna@firm.com' }),
    ]);
  });

  it('takes the first seen by old CRM ID, not the order given', () => {
    const results = owners([project('P-2', 'anna@other.com'), project('P-1', 'anna@firm.com')]);
    expect(results[0].issues).toEqual([
      expect.objectContaining({ applied_rule: 'owner_email_close', cleaned: 'anna@firm.com' }),
    ]);
    expect(results[1].issues).toEqual([]);
  });

  it('treats file emails that differ only in case as the same, certain', () => {
    const results = owners([
      project('P-1', 'Anna@Firm.com', 'Anna'),
      project('P-2', 'anna@firm.com', 'Anna'),
      project('P-3', 'anna@firm.com', 'Anna'),
    ]);
    expect(results[0].issues).toEqual([
      expect.objectContaining({
        applied_rule: 'owner_email_case',
        cleaned: 'anna@firm.com',
        certain: true,
      }),
    ]);
    expect(results.every(({ issues }) => issues.every(({ certain }) => certain))).toBe(true);
    expect(results.map(({ newPm }) => newPm?.email)).toEqual([
      'anna@firm.com',
      'anna@firm.com',
      'anna@firm.com',
    ]);
  });

  it('suggests a new PM with the owner name and email, and no issue, when nothing matches', () => {
    expect(owners([project('P-1', 'nia@new.com', 'Nia New')])).toEqual([
      { issues: [], newPm: { name: 'Nia New', email: 'nia@new.com' } },
    ]);
  });

  it('gives required_blank for a blank owner email', () => {
    const [result] = owners([project('P-1', '')]);
    expect(result.newPm).toBeNull();
    expect(result.issues).toEqual([
      expect.objectContaining({ column: 'owner_email', applied_rule: 'required_blank' }),
    ]);
  });
});
