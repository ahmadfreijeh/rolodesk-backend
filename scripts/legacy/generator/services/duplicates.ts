import { Faker, base, en, generateMersenne53Randomizer } from '@faker-js/faker';
import type {
  LegacyCleanData,
  LegacyCompany,
  LegacyExpertRow,
  LegacyMessyData,
  LegacyPlantedDefect,
  LegacyTruthEntity,
} from '../../../../src/types/legacy.types.js';
import { COMPANIES } from '../constants/companies.js';
import { DUPLICATES_FROM, EXPORT_DATE } from '../constants/dates.js';
import { NAME_KINDS, SHORT_NAMES } from '../constants/names.js';
import { companyVariant, typo } from '../helpers/name-variants.js';
import { EMAIL_DOMAINS, emailPart, withoutAccents } from '../helpers/people.js';
import { createdTimes } from '../helpers/times.js';

const DUPLICATE_RATE = 0.08;
// The share of company mentions that use another name. Legal names and
// misspellings come up most, because not every company has the other kinds.
const COMPANY_VARIANT_RATE = 0.12;

const COMPANY_BY_NAME = new Map(COMPANIES.map((company) => [company.name, company]));

function nextId(rows: string[]): number {
  return Math.max(0, ...rows.slice(-1).map(Number)) + 1;
}

// Renames some company mentions in the employment text and in the project
// restrictions. Returns the other names used, by main name.
function renameCompanies(
  random: Faker,
  { experts, projects }: LegacyCleanData,
  defects: LegacyPlantedDefect[],
): Map<string, Set<string>> {
  // Every company the files mention, including those never renamed.
  const used = new Map<string, Set<string>>();

  const rename = (
    name: string,
    defect: Pick<LegacyPlantedDefect, 'file' | 'rowId' | 'column'>,
  ): string => {
    const company = COMPANY_BY_NAME.get(name) as LegacyCompany;
    const others = used.get(name) ?? new Set();
    used.set(name, others);
    if (!random.datatype.boolean(COMPANY_VARIANT_RATE)) {
      return name;
    }
    for (const kind of random.helpers.shuffle(NAME_KINDS)) {
      const variant = companyVariant(random, company, kind);
      if (variant !== null) {
        others.add(variant);
        defects.push({ ...defect, type: `company_${kind}`, cleanValue: name });
        return variant;
      }
    }
    return name;
  };

  for (const row of experts) {
    row.employment_history = row.employment_history
      .split('; ')
      .map((role) => {
        const at = role.lastIndexOf(' at ') + ' at '.length;
        const name = role.slice(at);
        return (
          role.slice(0, at) +
          rename(name, { file: 'experts.csv', rowId: row.expert_id, column: 'employment_history' })
        );
      })
      .join('; ');
  }
  for (const row of projects) {
    if (row.restricted_companies !== '') {
      row.restricted_companies = row.restricted_companies
        .split('; ')
        .map((name) =>
          rename(name, {
            file: 'projects.csv',
            rowId: row.project_id,
            column: 'restricted_companies',
          }),
        )
        .join('; ');
    }
  }
  return used;
}

// Adds a second row for some experts. Each kind changes only the name or only
// the email; the rest is copied, except the ID and the time it was created.
// Returns the copy's ID by the first row's ID.
function duplicateExperts(
  random: Faker,
  { experts, clients, expertNames }: LegacyCleanData,
  defects: LegacyPlantedDefect[],
): Map<string, string> {
  const emails = new Set([
    ...experts.map((row) => row.email),
    ...clients.flatMap((row) => [row.contact_1_email, row.contact_2_email, row.contact_3_email]),
  ]);

  const otherEmail = (first: string, last: string): string => {
    const user = random.helpers.arrayElement([
      `${emailPart(first)[0]}${emailPart(last)}`,
      `${emailPart(last)}.${emailPart(first)}`,
    ]);
    const domain = random.helpers.arrayElement(EMAIL_DOMAINS);
    let email = `${user}@${domain}`;
    // Never someone else's address.
    for (let n = 2; emails.has(email); n++) {
      email = `${user}${n}@${domain}`;
    }
    emails.add(email);
    return email;
  };

  // What each kind changes on the copy, or null if it can't apply to the expert.
  const kinds: [
    string,
    (row: LegacyExpertRow, first: string, last: string) => Partial<LegacyExpertRow> | null,
  ][] = [
    ['exact', () => ({})],
    [
      'short_name',
      (_row, first, last) =>
        first in SHORT_NAMES ? { name: `${SHORT_NAMES[first]} ${last}` } : null,
    ],
    ['initial', (_row, first, last) => ({ name: `${[...first][0]}. ${last}` })],
    [
      'missing_accent',
      ({ name }) => (withoutAccents(name) === name ? null : { name: withoutAccents(name) }),
    ],
    [
      'name_typo',
      ({ name }) => {
        const wrong = typo(random, name);
        return wrong === null ? null : { name: wrong };
      },
    ],
    ['swapped_name', (_row, first, last) => ({ name: `${last} ${first}` })],
    ['different_email', (_row, first, last) => ({ email: otherEmail(first, last) })],
    [
      'email_case',
      ({ email }) => ({
        email: random.datatype.boolean()
          ? email.toUpperCase()
          : email.replace(/(^|\.)[a-z](?=.*@)/g, (start) => start.toUpperCase()),
      }),
    ],
  ];

  const wanted = Math.round(experts.length * DUPLICATE_RATE);
  const created = createdTimes(random, wanted, DUPLICATES_FROM, EXPORT_DATE);
  const copies = new Map<string, string>();
  const waiting = random.helpers.shuffle(experts);
  let id = nextId(experts.map((row) => row.expert_id));
  const added: LegacyExpertRow[] = [];
  // Kinds take turns, so each one gets its share.
  for (let turn = 0; added.length < wanted; turn++) {
    const [kind, change] = kinds[turn % kinds.length];
    for (let i = 0; i < waiting.length; i++) {
      const row = waiting[i];
      const name = expertNames.get(row.expert_id) as { first: string; last: string };
      const changes = change(row, name.first, name.last);
      if (changes !== null) {
        const copy = {
          ...row,
          ...changes,
          expert_id: String(id++),
          created_at: created[added.length],
        };
        added.push(copy);
        copies.set(row.expert_id, copy.expert_id);
        waiting.splice(i, 1);
        // The copy repeats the company names already changed on the first row.
        defects.push(
          ...defects
            .filter((defect) => defect.file === 'experts.csv' && defect.rowId === row.expert_id)
            .map((defect) => ({ ...defect, rowId: copy.expert_id })),
          {
            file: 'experts.csv',
            rowId: copy.expert_id,
            type: `duplicate_${kind}`,
            // An exact copy changes nothing, so it has no column.
            ...('name' in changes && { column: 'name', cleanValue: row.name }),
            ...('email' in changes && { column: 'email', cleanValue: row.email }),
          },
        );
        break;
      }
    }
  }
  experts.push(...added);
  return copies;
}

function truthEntities(
  prefix: string,
  rows: { id: string; name: string }[],
  copies: Map<string, string> = new Map(),
): LegacyTruthEntity[] {
  return rows.map(({ id, name }, index) => {
    const copy = copies.get(id);
    return {
      id: `${prefix}-${index + 1}`,
      name,
      rowIds: copy === undefined ? [id] : [id, copy],
    };
  });
}

// Adds duplicate experts and other names for the same company (TASK-028).
// Changes the clean data in place. Its random numbers are its own, so the clean
// data underneath doesn't depend on this step.
export function plantDuplicates(seed: number, clean: LegacyCleanData): LegacyMessyData {
  const random = new Faker({ locale: [en, base], randomizer: generateMersenne53Randomizer() });
  random.seed([seed, 28]);

  const defects: LegacyPlantedDefect[] = [];
  const people = clean.experts.map((row) => ({ id: row.expert_id, name: row.name }));
  const clients = clean.clients.map((row) => ({ id: row.client_id, name: row.name }));

  // Names first, so an exact copy of an expert stays exact.
  const otherNames = renameCompanies(random, clean, defects);
  for (const { name } of clients) {
    if (COMPANY_BY_NAME.has(name) && !otherNames.has(name)) {
      otherNames.set(name, new Set());
    }
  }
  const expertCopies = duplicateExperts(random, clean, defects);

  const { experts, projects } = clean;
  return {
    data: { experts, clients: clean.clients, projects },
    people: truthEntities('person', people, expertCopies),
    clients: truthEntities('client', clients),
    owners: clean.owners,
    // In the order of the company list, so it doesn't depend on who came first.
    companies: COMPANIES.filter(({ name }) => otherNames.has(name)).map(({ name }) => ({
      name,
      otherNames: [...(otherNames.get(name) ?? [])].sort(),
    })),
    defects,
  };
}
