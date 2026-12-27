import type {
  FileEmail,
  ImportIssue,
  ImportRecord,
  ImportUser,
  MatchRow,
  NewPm,
  OwnerIndex,
} from '../../../../src/types/legacy-import.types.js';
import { ROLES } from '../../../../src/types/roles.types.js';
import { issue, noFix } from './issues.js';
import { byLegacyId, oneLetterOff, plainName } from './matching.js';

const CONTACT_NAMES = ['contact_1_name', 'contact_2_name', 'contact_3_name'];

// The client a project points at must be a staged client row that isn't
// failed. No fix if not.
export function checkClient(
  values: ImportRecord,
  clients: Map<string, ImportRecord>,
): { client: ImportRecord | null; issues: ImportIssue[] } {
  const id = values.client_id ?? '';
  const client = clients.get(id) ?? null;
  return client === null
    ? {
        client,
        issues: [noFix('client_id', id, 'No staged client has this ID.', 'missing_client')],
      }
    : { client, issues: [] };
}

// The main contact must be one of the client's contacts, without regard to
// accents, case or spaces (certain). One letter off is a guess. No fix if not.
export function checkMainContact(values: ImportRecord, client: ImportRecord): ImportIssue[] {
  const raw = values.main_contact ?? '';
  const wanted = plainName(raw);
  const contacts = CONTACT_NAMES.map((column) => client[column] ?? '').filter(
    (name) => name !== '',
  );
  const same = contacts.find((name) => plainName(name) === wanted);
  if (same !== undefined) {
    return same === raw
      ? []
      : [
          issue(
            'main_contact',
            raw,
            `The main contact is the client's contact "${same}", written another way.`,
            'contact_name',
            same,
            true,
          ),
        ];
  }
  const close =
    wanted === '' ? undefined : contacts.find((name) => oneLetterOff(plainName(name), wanted));
  if (close !== undefined) {
    return [
      issue(
        'main_contact',
        raw,
        `The main contact may be a misspelling of the client's contact "${close}".`,
        'contact_spelling',
        close,
        false,
      ),
    ];
  }
  return [
    noFix(
      'main_contact',
      raw,
      "The main contact is not one of the client's contacts.",
      'contact_unknown',
    ),
  ];
}

// The users and the owner emails in the file, by email in lower case. Each
// file email is written the way it is used most, then first.
export function ownerIndex(users: ImportUser[], projects: MatchRow[]): OwnerIndex {
  const spellings = new Map<string, Map<string, Omit<FileEmail, 'email'>>>();
  projects
    .toSorted((a, b) => byLegacyId(a.legacyId, b.legacyId))
    .forEach(({ values }, at) => {
      const email = (values.owner_email ?? '').trim();
      if (email === '') {
        return;
      }
      const byText = spellings.get(email.toLowerCase()) ?? new Map();
      spellings.set(email.toLowerCase(), byText);
      const seen = byText.get(email);
      byText.set(email, {
        count: (seen?.count ?? 0) + 1,
        first: seen?.first ?? at,
        name: seen?.name ?? values.owner ?? '',
      });
    });
  const emails = new Map<string, FileEmail>();
  for (const [lower, byText] of spellings) {
    const ranked = [...byText].toSorted(([, a], [, b]) => b.count - a.count || a.first - b.first);
    const all = [...byText.values()];
    emails.set(lower, {
      email: ranked[0][0],
      count: all.reduce((sum, one) => sum + one.count, 0),
      first: Math.min(...all.map((one) => one.first)),
      name: all.toSorted((a, b) => a.first - b.first)[0].name,
    });
  }
  return {
    users: new Map(users.map((user) => [user.email.toLowerCase(), user])),
    emails,
  };
}

// One letter off, or the same name on another domain.
export function closeEmails(a: string, b: string): boolean {
  const [userA, domainA] = a.split('@');
  const [userB, domainB] = b.split('@');
  return oneLetterOff(a, b) || (userA === userB && domainA !== domainB);
}

// The owning PM by owner_email (TASK-033). The same email in any case as a PM
// user or another owner email is certain. A user who isn't a PM has no fix. A
// close email is a guess, "use this email": a PM user's, or the owner email
// used on more projects (on a tie, the one seen first). With no match, newPm
// is the user import would create, and there is no issue.
export function checkOwner(
  values: ImportRecord,
  index: OwnerIndex,
): { issues: ImportIssue[]; newPm: NewPm | null } {
  const raw = (values.owner_email ?? '').trim();
  if (raw === '') {
    return {
      issues: [
        noFix(
          'owner_email',
          values.owner_email ?? '',
          "The owner's email is blank.",
          'required_blank',
        ),
      ],
      newPm: null,
    };
  }
  const lower = raw.toLowerCase();
  const user = index.users.get(lower);
  if (user !== undefined) {
    if (user.role !== ROLES.PM) {
      return {
        issues: [
          noFix(
            'owner_email',
            raw,
            `The owner's email belongs to a user who is a ${user.role}, not a PM.`,
            'owner_not_pm',
          ),
        ],
        newPm: null,
      };
    }
    return { issues: caseIssue(raw, user.email), newPm: null };
  }

  const own = index.emails.get(lower) as FileEmail;
  const issues = caseIssue(raw, own.email);
  const pm = [...index.users.values()]
    .filter(({ role, email }) => role === ROLES.PM && closeEmails(lower, email.toLowerCase()))
    .map(({ email }) => email)[0];
  const other = [...index.emails]
    .filter(
      ([email, one]) =>
        email !== lower &&
        closeEmails(lower, email) &&
        (one.count > own.count || (one.count === own.count && one.first < own.first)),
    )
    .toSorted(([, a], [, b]) => b.count - a.count || a.first - b.first)
    .map(([, one]) => one.email)[0];
  const close = pm ?? other;
  if (close !== undefined) {
    issues.push(
      issue(
        'owner_email',
        own.email,
        `The owner's email may be a typo of "${close}": use this email if it is the same PM.`,
        'owner_email_close',
        close,
        false,
      ),
    );
    return { issues, newPm: null };
  }
  return { issues, newPm: { name: own.name, email: own.email } };
}

function caseIssue(raw: string, email: string): ImportIssue[] {
  return raw === email
    ? []
    : [
        issue(
          'owner_email',
          raw,
          `The owner's email is "${email}" in another case.`,
          'owner_email_case',
          email,
          true,
        ),
      ];
}
