import { describe, expect, it } from 'vitest';
import {
  COMPANY_SIMILARITY,
  checkEmploymentCompanies,
  checkRestrictedCompanies,
  employmentCompanies,
  matchCompanies,
  restrictedCompanies,
  withoutLegalEnding,
} from '../../../scripts/legacy/import/rules/companies.js';
import type { CloseName, KnownCompanyName } from '../../../src/types/legacy-import.types.js';

function mentions(...names: string[]) {
  return names.map((name, order) => ({ name, order }));
}

function company(name: string, companyId = 1): KnownCompanyName {
  return { companyId, company: name, name, alias: false };
}

function alias(name: string, of: string, companyId = 1): KnownCompanyName {
  return { companyId, company: of, name, alias: true };
}

const certain = (rule: string, from: string, to: string) => [{ rule, from, to, certain: true }];
const guess = (from: string, to: string) => [
  { rule: 'company_spelling', from, to, certain: false },
];

// TASK-033: company names are matched against existing companies, aliases and
// the other names in the run. Only a changed name is an issue.
describe('withoutLegalEnding', () => {
  it.each([
    ['The Boeing Company', 'Boeing'],
    ['Banco Santander, S.A.', 'Banco Santander'],
    ['Johnson & Co.', 'Johnson'],
    ['Apple Inc', 'Apple'],
    ['Apple, Inc.', 'Apple'],
    ['Acme Incorporated', 'Acme'],
    ['Acme Corp', 'Acme'],
    ['Acme Corporation', 'Acme'],
    ['Siemens AG', 'Siemens'],
    ['BASF SE', 'BASF'],
    ['Bosch GmbH', 'Bosch'],
    ['Tesco Ltd', 'Tesco'],
    ['Tesco Limited', 'Tesco'],
    ['Tesco PLC', 'Tesco'],
    ['Tesco plc', 'Tesco'],
    ['Shell p.l.c.', 'Shell'],
    ['Acme LLC', 'Acme'],
    ['Philips N.V.', 'Philips'],
    ['Proximus SA/NV', 'Proximus'],
    ['Maersk A/S', 'Maersk'],
    ['Equinor ASA', 'Equinor'],
    ['Heineken B.V.', 'Heineken'],
  ])('reduces %j to %j', (name, short) => {
    expect(withoutLegalEnding(name)).toBe(short);
  });

  it('leaves a name with no legal ending as it is', () => {
    expect(withoutLegalEnding('Volkswagen Group')).toBe('Volkswagen Group');
  });
});

describe('matchCompanies', () => {
  it('keeps the threshold at 0.5', () => {
    expect(COMPANY_SIMILARITY).toBe(0.5);
  });

  it('gives no step for an exact match to a known company', () => {
    const steps = matchCompanies(mentions('BMW'), [company('BMW')], []);
    expect(steps.get('BMW')).toEqual([]);
  });

  it('gives no step for a new company', () => {
    const steps = matchCompanies(mentions('Unilever', 'Unilever'), [], []);
    expect(steps.get('Unilever')).toEqual([]);
  });

  it('matches a known company in another case, certain', () => {
    const steps = matchCompanies(mentions('bmw'), [company('BMW')], []);
    expect(steps.get('bmw')).toEqual(certain('company_case', 'bmw', 'BMW'));
  });

  it('matches a known alias in any case, certain', () => {
    const known = [company('BMW'), alias('Bayerische Motoren Werke', 'BMW')];
    const steps = matchCompanies(
      mentions('Bayerische Motoren Werke', 'bayerische motoren werke'),
      known,
      [],
    );
    expect(steps.get('Bayerische Motoren Werke')).toEqual(
      certain('company_alias', 'Bayerische Motoren Werke', 'BMW'),
    );
    expect(steps.get('bayerische motoren werke')).toEqual(
      certain('company_alias', 'bayerische motoren werke', 'BMW'),
    );
  });

  it('matches a known company with a legal ending, certain', () => {
    const steps = matchCompanies(mentions('Siemens AG'), [company('Siemens')], []);
    expect(steps.get('Siemens AG')).toEqual(certain('company_legal', 'Siemens AG', 'Siemens'));
  });

  it.each([
    ['The Boeing Company', 'Boeing'],
    ['Banco Santander, S.A.', 'Banco Santander'],
    ['Johnson & Co.', 'Johnson'],
  ])('matches %j to %j in the run, certain', (legal, plain) => {
    const steps = matchCompanies(mentions(legal, plain), [], []);
    expect(steps.get(legal)).toEqual(certain('company_legal', legal, plain));
    expect(steps.get(plain)).toEqual([]);
  });

  it('prefers the name without the legal ending even when the legal name is used more', () => {
    const steps = matchCompanies(
      mentions('The Boeing Company', 'The Boeing Company', 'Boeing'),
      [],
      [],
    );
    expect(steps.get('The Boeing Company')).toEqual(
      certain('company_legal', 'The Boeing Company', 'Boeing'),
    );
    expect(steps.get('Boeing')).toEqual([]);
  });

  it('takes the most used of two spellings in another case', () => {
    const steps = matchCompanies(mentions('bmw', 'BMW', 'BMW'), [], []);
    expect(steps.get('bmw')).toEqual(certain('company_case', 'bmw', 'BMW'));
    expect(steps.get('BMW')).toEqual([]);
  });

  it('takes the first seen of two spellings used as often', () => {
    const steps = matchCompanies(mentions('bmw', 'BMW'), [], []);
    expect(steps.get('BMW')).toEqual(certain('company_case', 'BMW', 'bmw'));
    expect(steps.get('bmw')).toEqual([]);
  });

  it('guesses a close spelling from a pg_trgm pair', () => {
    const close: CloseName[] = [
      { name: 'Volkswegan', other: 'Volkswagen', similarity: 0.6 },
      { name: 'Volkswagen', other: 'Volkswegan', similarity: 0.6 },
    ];
    const steps = matchCompanies(mentions('Volkswagen', 'Volkswagen', 'Volkswegan'), [], close);
    expect(steps.get('Volkswegan')).toEqual(guess('Volkswegan', 'Volkswagen'));
    expect(steps.get('Volkswagen')).toEqual([]);
  });

  it('treats a name with no pg_trgm pair and more than one letter off as new', () => {
    const steps = matchCompanies(mentions('Volkswagen', 'Volkswegan'), [], []);
    expect(steps.get('Volkswegan')).toEqual([]);
    expect(steps.get('Volkswagen')).toEqual([]);
  });

  it('guesses a close spelling of a known company from a pg_trgm pair', () => {
    const close: CloseName[] = [{ name: 'Volkswegan', other: 'Volkswagen', similarity: 0.6 }];
    const steps = matchCompanies(mentions('Volkswegan'), [company('Volkswagen')], close);
    expect(steps.get('Volkswegan')).toEqual(guess('Volkswegan', 'Volkswagen'));
  });

  it('guesses a swapped letter on a short name that pg_trgm misses', () => {
    const steps = matchCompanies(mentions('Pfizer', 'Pfizer', 'Pfiezr'), [], []);
    expect(steps.get('Pfiezr')).toEqual(guess('Pfiezr', 'Pfizer'));
    expect(steps.get('Pfizer')).toEqual([]);
  });

  it('guesses one letter off a known company', () => {
    const steps = matchCompanies(mentions('Rcohe'), [company('Roche')], []);
    expect(steps.get('Rcohe')).toEqual(guess('Rcohe', 'Roche'));
  });

  it('guesses one letter off on a name of 4 letters', () => {
    const steps = matchCompanies(mentions('Audi', 'Audi', 'Audo'), [], []);
    expect(steps.get('Audo')).toEqual(guess('Audo', 'Audi'));
  });

  it('does not use one letter off when the longer name has fewer than 4 letters', () => {
    const steps = matchCompanies(mentions('BP', 'BP', 'HP'), [], []);
    expect(steps.get('HP')).toEqual([]);
    expect(steps.get('BP')).toEqual([]);
  });

  it('points a close spelling at the most used name, even when seen later', () => {
    const steps = matchCompanies(mentions('Pfiezr', 'Pfizer', 'Pfizer'), [], []);
    expect(steps.get('Pfiezr')).toEqual(guess('Pfiezr', 'Pfizer'));
    expect(steps.get('Pfizer')).toEqual([]);
  });

  it('points a close spelling at the first seen name on a tie', () => {
    const steps = matchCompanies(mentions('Pfiezr', 'Pfizer'), [], []);
    expect(steps.get('Pfizer')).toEqual(guess('Pfizer', 'Pfiezr'));
    expect(steps.get('Pfiezr')).toEqual([]);
  });
});

describe('employmentCompanies and restrictedCompanies', () => {
  it('reads the companies of a standard employment text', () => {
    expect(
      employmentCompanies(
        '2019-03-04 to present: Head of Sales at BMW; 2015-01-01 to 2019-03-03: Analyst at Audi AG',
      ),
    ).toEqual(['BMW', 'Audi AG']);
  });

  it('reads no companies from a blank or unreadable employment text', () => {
    expect(employmentCompanies('')).toEqual([]);
    expect(employmentCompanies('worked at BMW for a while')).toEqual([]);
  });

  it('splits restricted companies on "; "', () => {
    expect(restrictedCompanies('BMW; Audi AG')).toEqual(['BMW', 'Audi AG']);
    expect(restrictedCompanies('')).toEqual([]);
  });
});

describe('checkEmploymentCompanies and checkRestrictedCompanies', () => {
  const steps = matchCompanies(
    mentions('bmw', 'The Boeing Company', 'Boeing', 'Audi'),
    [company('BMW')],
    [],
  );

  it('chains issues on the whole employment text, one per changed name', () => {
    const raw =
      '2019-03-04 to present: Head of Sales at bmw; 2015-01-01 to 2019-03-03: Analyst at The Boeing Company';
    const middle =
      '2019-03-04 to present: Head of Sales at BMW; 2015-01-01 to 2019-03-03: Analyst at The Boeing Company';
    const fixed =
      '2019-03-04 to present: Head of Sales at BMW; 2015-01-01 to 2019-03-03: Analyst at Boeing';
    const result = checkEmploymentCompanies('employment_history', raw, steps);
    expect(result.value).toBe(fixed);
    expect(result.issues).toEqual([
      expect.objectContaining({
        column: 'employment_history',
        raw,
        cleaned: middle,
        applied_rule: 'company_case',
        certain: true,
      }),
      expect.objectContaining({
        column: 'employment_history',
        raw: middle,
        cleaned: fixed,
        applied_rule: 'company_legal',
        certain: true,
      }),
    ]);
  });

  it('chains issues on the whole restricted companies text', () => {
    const result = checkRestrictedCompanies(
      'restricted_companies',
      'Audi; bmw; The Boeing Company',
      steps,
    );
    expect(result.value).toBe('Audi; BMW; Boeing');
    expect(result.issues).toEqual([
      expect.objectContaining({
        raw: 'Audi; bmw; The Boeing Company',
        cleaned: 'Audi; BMW; The Boeing Company',
        applied_rule: 'company_case',
      }),
      expect.objectContaining({
        raw: 'Audi; BMW; The Boeing Company',
        cleaned: 'Audi; BMW; Boeing',
        applied_rule: 'company_legal',
      }),
    ]);
  });

  it('marks a close spelling as a guess on the column', () => {
    const result = checkRestrictedCompanies(
      'restricted_companies',
      'Pfiezr',
      matchCompanies(mentions('Pfizer', 'Pfizer', 'Pfiezr'), [], []),
    );
    expect(result).toEqual({
      value: 'Pfizer',
      issues: [
        expect.objectContaining({
          raw: 'Pfiezr',
          cleaned: 'Pfizer',
          applied_rule: 'company_spelling',
          certain: false,
        }),
      ],
    });
  });

  it('has no issue when every name matches exactly or is new', () => {
    expect(checkRestrictedCompanies('restricted_companies', 'Audi; Boeing', steps)).toEqual({
      value: 'Audi; Boeing',
      issues: [],
    });
  });

  it('leaves an employment text it can not read alone', () => {
    expect(checkEmploymentCompanies('employment_history', 'worked at bmw', steps)).toEqual({
      value: 'worked at bmw',
      issues: [],
    });
  });
});
