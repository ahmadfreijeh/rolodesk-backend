import type {
  CloseName,
  CompanyGroup,
  CompanyMention,
  CompanyStep,
  ImportIssue,
  KnownCompanyName,
  RuleResult,
} from '../../../../src/types/legacy-import.types.js';
import { readStandardRoles, writeRoles } from './employment.js';
import { issue } from './issues.js';
import { oneLetterOff } from './matching.js';

// The pg_trgm similarity from which two company names are a close spelling.
// Distinct real company names in the generated data stay below 0.36, but some
// legal names of different companies reach 0.4.
export const COMPANY_SIMILARITY = 0.5;

// One letter off says nothing about names shorter than this ("BP", "HP").
const MIN_LETTER_OFF = 4;

function letterOff(a: string, b: string): boolean {
  return (
    Math.max(a.length, b.length) >= MIN_LETTER_OFF && oneLetterOff(a.toLowerCase(), b.toLowerCase())
  );
}

// Legal endings, matched in any case, with or without a comma or "&" before.
const LEGAL_ENDINGS = [
  'Inc',
  'Inc.',
  'Incorporated',
  'Corp',
  'Corp.',
  'Corporation',
  'Company',
  'Co.',
  'AG',
  'SE',
  'GmbH',
  'Ltd',
  'Ltd.',
  'Limited',
  'PLC',
  'p.l.c.',
  'LLC',
  'S.A.',
  'N.V.',
  'SA/NV',
  'A/S',
  'ASA',
  'B.V.',
];
const ENDING = new RegExp(
  `,?\\s+(?:&\\s+)?(?:${LEGAL_ENDINGS.map((ending) => ending.replace(/[./]/g, '\\$&')).join('|')})$`,
  'i',
);

// "The Boeing Company" → "Boeing", "Banco Santander, S.A." → "Banco Santander".
export function withoutLegalEnding(name: string): string {
  let short = name.trim();
  for (let before = ''; before !== short;) {
    before = short;
    short = short.replace(ENDING, '').replace(/^the\s+/i, '');
  }
  return short === '' ? name.trim() : short;
}

function keyOf(name: string): string {
  return withoutLegalEnding(name).toLowerCase();
}

// The name of a group: one without a legal ending if there is one, then the
// most used, then the first seen.
function pickName(names: string[], uses: Map<string, CompanyMention[]>): string {
  const plain = names.filter((name) => withoutLegalEnding(name) === name);
  const ranked = (plain.length > 0 ? plain : names).toSorted((a, b) => {
    const [ua, ub] = [uses.get(a) ?? [], uses.get(b) ?? []];
    return ub.length - ua.length || ua[0].order - ub[0].order || a.localeCompare(b);
  });
  return ranked[0];
}

// What each name written in this run becomes (TASK-033): the same name in any
// case, an alias or without a legal ending is certain; a close spelling is a
// guess. A name that matches exactly, or matches nothing, gets no steps.
// close holds the pg_trgm pairs between names without their legal endings.
export function matchCompanies(
  mentions: CompanyMention[],
  known: KnownCompanyName[],
  close: CloseName[],
): Map<string, CompanyStep[]> {
  const uses = new Map<string, CompanyMention[]>();
  for (const mention of mentions.toSorted((a, b) => a.order - b.order)) {
    uses.set(mention.name, [...(uses.get(mention.name) ?? []), mention]);
  }
  const knownByName = new Map<string, KnownCompanyName>();
  const knownByKey = new Map<string, KnownCompanyName>();
  for (const one of known.toSorted((a, b) => Number(a.alias) - Number(b.alias))) {
    if (!knownByName.has(one.name.toLowerCase())) {
      knownByName.set(one.name.toLowerCase(), one);
    }
    if (!knownByKey.has(keyOf(one.name))) {
      knownByKey.set(keyOf(one.name), one);
    }
  }

  const byKey = new Map<string, string[]>();
  for (const name of uses.keys()) {
    byKey.set(keyOf(name), [...(byKey.get(keyOf(name)) ?? []), name]);
  }
  const groups: CompanyGroup[] = [...byKey.entries()].map(([key, names]) => {
    const match =
      names.map((name) => knownByName.get(name.toLowerCase())).find(Boolean) ?? knownByKey.get(key);
    const counts = names.map((name) => uses.get(name) ?? []);
    return {
      names,
      count: counts.reduce((sum, list) => sum + list.length, 0),
      first: Math.min(...counts.map((list) => list[0].order)),
      company: match?.company ?? pickName(names, uses),
      known: match !== undefined,
    };
  });

  const steps = new Map<string, CompanyStep[]>();
  for (const group of groups) {
    for (const name of group.names) {
      steps.set(
        name,
        name === group.company ? [] : [certainStep(name, group.company, knownByName)],
      );
    }
  }

  // A close spelling (pg_trgm, or one letter off) points at a known company,
  // or at a name used more (then seen earlier) that isn't itself a close
  // spelling.
  const knownKeys = new Map([...knownByKey].map(([, one]) => [withoutLegalEnding(one.name), one]));
  const roots = new Map<string, string>();
  // Every name written for a root's company, in lower case.
  const rootNames = new Map<string, string>();
  const addRoot = (group: CompanyGroup) => {
    roots.set(withoutLegalEnding(group.company), group.company);
    for (const name of [group.company, ...group.names]) {
      rootNames.set(name.toLowerCase(), group.company);
    }
  };
  groups.filter(({ known }) => known).forEach(addRoot);
  const ranked = groups
    .filter(({ known }) => !known)
    .toSorted((a, b) => b.count - a.count || a.first - b.first);
  for (const group of ranked) {
    const own = withoutLegalEnding(group.company);
    const similar = new Map(
      close.filter(({ name }) => name === own).map(({ other, similarity }) => [other, similarity]),
    );
    const byKey = [...knownKeys.keys(), ...roots.keys()]
      .filter((other) => similar.has(other) || letterOff(own, other))
      .toSorted(
        (a, b) =>
          Number(knownKeys.has(b)) - Number(knownKeys.has(a)) ||
          (similar.get(b) ?? COMPANY_SIMILARITY) - (similar.get(a) ?? COMPANY_SIMILARITY),
      )
      .map((other) => knownKeys.get(other)?.company ?? roots.get(other));
    const byName = [...rootNames]
      .filter(([name]) => letterOff(group.company, name))
      .map(([, company]) => company);
    const target = [...byKey, ...byName].find(
      (company) => company !== undefined && company !== group.company,
    );
    if (target === undefined) {
      addRoot(group);
      continue;
    }
    for (const name of group.names) {
      steps.get(name)?.push({
        rule: 'company_spelling',
        from: group.company,
        to: target,
        certain: false,
      });
    }
  }
  return steps;
}

function certainStep(
  name: string,
  company: string,
  knownByName: Map<string, KnownCompanyName>,
): CompanyStep {
  const rule =
    name.toLowerCase() === company.toLowerCase()
      ? 'company_case'
      : knownByName.get(name.toLowerCase())?.alias
        ? 'company_alias'
        : 'company_legal';
  return { rule, from: name, to: company, certain: true };
}

const STEP_TEXT: Record<CompanyStep['rule'], (step: CompanyStep) => string> = {
  company_case: ({ from, to }) => `"${from}" is the company "${to}" in another case.`,
  company_alias: ({ from, to }) => `"${from}" is another name of the company "${to}".`,
  company_legal: ({ from, to }) => `"${from}" is the company "${to}" with a legal ending.`,
  company_spelling: ({ from, to }) => `"${from}" may be a misspelling of the company "${to}".`,
};

// Issues for the steps of each name in a list, rewriting the whole column
// each time so the issues chain.
function rename(
  column: string,
  raw: string,
  names: string[],
  write: (names: string[]) => string,
  steps: Map<string, CompanyStep[]>,
): RuleResult {
  const issues: ImportIssue[] = [];
  const current = [...names];
  let value = raw;
  current.forEach((name, at) => {
    for (const step of steps.get(name) ?? []) {
      current[at] = step.to;
      const next = write(current);
      issues.push(issue(column, value, STEP_TEXT[step.rule](step), step.rule, next, step.certain));
      value = next;
    }
  });
  return { value, issues };
}

// The companies of the roles in a standard employment text, or none if it
// can't be read.
export function employmentCompanies(text: string): string[] {
  return readStandardRoles(text)?.map(({ company }) => company) ?? [];
}

export function restrictedCompanies(text: string): string[] {
  return text === '' ? [] : text.split('; ').map((name) => name.trim());
}

export function checkEmploymentCompanies(
  column: string,
  raw: string,
  steps: Map<string, CompanyStep[]>,
): RuleResult {
  const roles = readStandardRoles(raw);
  if (roles === null) {
    return { value: raw, issues: [] };
  }
  return rename(
    column,
    raw,
    roles.map(({ company }) => company),
    (names) => writeRoles(roles.map((role, at) => ({ ...role, company: names[at] }))),
    steps,
  );
}

export function checkRestrictedCompanies(
  column: string,
  raw: string,
  steps: Map<string, CompanyStep[]>,
): RuleResult {
  return rename(column, raw, restrictedCompanies(raw), (names) => names.join('; '), steps);
}
