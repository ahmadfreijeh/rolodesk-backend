import type { ImportIssue, RuleResult } from '../../../../src/types/legacy-import.types.js';
import { issue, noFix } from './issues.js';

// Known spellings of each picklist value, as the old CRM's users typed them.
// Matched without regard to case. A spelling not listed has no fix.

export const COUNTRIES: Record<string, string[]> = {
  'United States': ['US', 'USA', 'U.S.', 'U.S.A.', 'United States of America'],
  'United Kingdom': ['UK', 'U.K.', 'Great Britain', 'England'],
  India: ['IN', 'Bharat'],
  Germany: ['DE', 'Deutschland'],
  Switzerland: ['CH', 'Schweiz', 'Suisse'],
  France: ['FR'],
  Spain: ['ES', 'España'],
  Mexico: ['MX', 'México'],
  Italy: ['IT', 'Italia'],
  Netherlands: ['NL', 'Holland', 'The Netherlands'],
  Poland: ['PL', 'Polska'],
  'Czech Republic': ['CZ', 'Czechia', 'Czech Rep.'],
  Sweden: ['SE', 'Sverige'],
  Turkey: ['TR', 'Türkiye'],
  Brazil: ['BR', 'Brasil'],
  Canada: ['CA'],
  Australia: ['AU', 'AUS'],
  'South Africa': ['ZA', 'RSA', 'S. Africa'],
  Norway: ['NO', 'Norge'],
  Denmark: ['DK', 'Danmark'],
  Japan: ['JP', 'JPN'],
  Kuwait: ['KW', 'State of Kuwait'],
  'United Arab Emirates': ['UAE', 'U.A.E.', 'Emirates'],
  Singapore: ['SG', 'SGP'],
};

// The 14 sectors.
export const SECTORS: Record<string, string[]> = {
  Automotive: ['Auto', 'Automotives', 'Cars'],
  'Aerospace and Defence': ['Aerospace & Defense', 'Aerospace & Defence', 'A&D', 'Aerospace'],
  Banking: ['Banks', 'Financial Services'],
  'Consumer Goods': ['FMCG', 'CPG', 'Consumer'],
  Energy: ['Oil & Gas', 'Energy/Utilities'],
  Healthcare: ['Health Care', 'Health'],
  Industrials: ['Industrial', 'Manufacturing'],
  Insurance: ['Insurers', 'Ins.'],
  'Media and Entertainment': ['Media', 'Media & Ent.', 'TMT - Media'],
  Pharmaceuticals: ['Pharma', 'Pharmaceutical'],
  Retail: ['Retailers'],
  Technology: ['Tech', 'IT', 'Hi-Tech'],
  Telecommunications: ['Telecom', 'Telco', 'Telecoms'],
  'Transport and Logistics': ['Logistics', 'Transportation', 'T&L'],
};

export const CLIENT_TYPES: Record<string, string[]> = {
  consulting: ['Consultancy', 'Consulting firm', 'cons.'],
  fund: ['Investment fund', 'PE', 'Hedge Fund/PE'],
  corporate: ['Corp', 'Company', 'corp.'],
};

export const PROJECT_STATUSES: Record<string, string[]> = {
  Open: ['active', '1', 'In progress'],
  Closed: ['inactive', '0', 'Done'],
};

// Spelling, in lower case, to value. Each value is also a spelling of itself.
function lookup(map: Record<string, string[]>): Map<string, string> {
  return new Map(
    Object.entries(map).flatMap(([value, spellings]) =>
      [value, ...spellings].map((spelling) => [spelling.toLowerCase(), value] as const),
    ),
  );
}

const LOOKUPS = new Map<Record<string, string[]>, Map<string, string>>(
  [COUNTRIES, SECTORS, CLIENT_TYPES, PROJECT_STATUSES].map((map) => [map, lookup(map)]),
);

// The value a spelling stands for, or null if it isn't on the map.
export function pick(map: Record<string, string[]>, spelling: string): string | null {
  return LOOKUPS.get(map)?.get(spelling.trim().toLowerCase()) ?? null;
}

// One picklist value. A blank one is left to the required checks.
export function checkPicklist(
  column: string,
  raw: string,
  map: Record<string, string[]>,
): RuleResult {
  if (raw === '') {
    return { value: raw, issues: [] };
  }
  const value = pick(map, raw);
  if (value === null) {
    return {
      value: raw,
      issues: [noFix(column, raw, `"${raw}" is not a known spelling.`, 'picklist_unknown')],
    };
  }
  if (value === raw) {
    return { value, issues: [] };
  }
  return {
    value,
    issues: [
      issue(column, raw, `"${raw}" is spelled another way.`, 'picklist_spelling', value, true),
    ],
  };
}

// The expert's sectors, separated by semicolons. Needs at least one it can read.
export function checkSectors(column: string, raw: string): RuleResult {
  const issues: ImportIssue[] = [];
  const spellings = raw
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part !== '');
  const unknown = spellings.filter((spelling) => pick(SECTORS, spelling) === null);
  const sectors = [
    ...new Set(spellings.map((spelling) => pick(SECTORS, spelling)).filter((s) => s !== null)),
  ];
  const value = sectors.join('; ');

  if (unknown.length > 0) {
    issues.push(
      noFix(column, raw, `Unknown sector spelling: ${unknown.join(', ')}.`, 'picklist_unknown'),
    );
  } else if (value !== raw) {
    issues.push(
      issue(column, raw, 'Sectors are spelled another way.', 'picklist_spelling', value, true),
    );
  }
  if (sectors.length === 0) {
    issues.push(noFix(column, raw, 'The expert has no sector that can be read.', 'sectors_none'));
  }
  return { value: unknown.length > 0 ? raw : value, issues };
}
