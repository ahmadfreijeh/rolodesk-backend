import type { Faker } from '@faker-js/faker';
import type { LegacyCompany, LegacyNameKind } from '../../../../src/types/legacy.types.js';
import { COMPANIES } from '../constants/companies.js';

// Every name in the company list, so a misspelling can't turn into one of them.
const KNOWN_NAMES = new Set(
  COMPANIES.flatMap(({ name, legal, brand, abbreviation, oldName }) => [
    name,
    legal,
    brand,
    abbreviation,
    oldName,
  ]),
);

// One slip of the keyboard in a word of 4 letters or more: a letter dropped,
// doubled, or swapped with the next. The first letter stays. Returns null if no
// word is long enough.
export function typo(random: Faker, text: string): string | null {
  const words = [...text.matchAll(/\p{L}{4,}/gu)];
  if (words.length === 0) {
    return null;
  }
  const word = random.helpers.arrayElement(words);
  const at = word.index + random.number.int({ min: 1, max: word[0].length - 2 });
  const [before, letter, next, after] = [
    text.slice(0, at),
    text[at],
    text[at + 1],
    text.slice(at + 2),
  ];
  const slips = [`${before}${next}${after}`, `${before}${letter}${letter}${next}${after}`];
  // Swapping two of the same letter would change nothing.
  if (letter !== next) {
    slips.push(`${before}${next}${letter}${after}`);
  }
  return random.helpers.arrayElement(slips);
}

function misspelling(random: Faker, company: LegacyCompany): string | null {
  // Short names such as IBM have nothing to misspell, so use the legal name.
  const text = typo(random, company.name) ?? typo(random, company.legal);
  return text === null || KNOWN_NAMES.has(text) ? null : text;
}

// Another name of this kind for a company, or null if it has none.
export function companyVariant(
  random: Faker,
  company: LegacyCompany,
  kind: LegacyNameKind,
): string | null {
  const names: Record<LegacyNameKind, () => string | null | undefined> = {
    legal: () => company.legal,
    brand: () => company.brand,
    abbreviation: () => company.abbreviation,
    misspelling: () => misspelling(random, company),
    old_name: () => company.oldName,
  };
  const name = names[kind]();
  return !name || name === company.name ? null : name;
}
