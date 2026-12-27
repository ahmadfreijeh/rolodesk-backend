import { Faker, base, en } from '@faker-js/faker';
import type { Randomizer } from '@faker-js/faker';
import type { LegacyPerson, LegacyRegion } from '../../../../src/types/legacy.types.js';
import { COUNTRIES } from '../constants/countries.js';

export const EMAIL_DOMAINS = ['example.com', 'example.org', 'example.net'];
const MAX_TRIES = 1000;

// Letters that don't split into a plain letter and an accent.
const PLAIN_LETTERS: Record<string, string> = {
  ß: 'ss',
  ł: 'l',
  Ł: 'L',
  ø: 'o',
  Ø: 'O',
  æ: 'ae',
  Æ: 'Ae',
  đ: 'd',
  Đ: 'D',
  ı: 'i',
};

// Every country shares one randomizer, so the seed decides everything.
export function createRegions(randomizer: Randomizer): LegacyRegion[] {
  return COUNTRIES.map((country) => ({
    ...country,
    faker: new Faker({ locale: [country.locale, en, base], randomizer }),
  }));
}

// "Łucja Müller" → "Lucja Muller".
export function withoutAccents(text: string): string {
  return text
    .replace(/[ßłŁøØæÆđĐı]/g, (letter) => PLAIN_LETTERS[letter])
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

export function emailPart(text: string): string {
  return withoutAccents(text)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

// Returns a function that makes fictional people. Two people may share a name,
// as in real life, but never an email or a phone number: in the clean data a
// shared one would wrongly suggest they are the same person.
export function createPeople(): (region: LegacyRegion) => LegacyPerson {
  const emails = new Set<string>();
  const phones = new Set<string>();

  return ({ faker, name: country, phone: pattern }) => {
    const sex = faker.helpers.arrayElement(['female', 'male'] as const);
    const first = faker.person.firstName(sex);
    const last = faker.person.lastName(sex);

    const user = `${emailPart(first)}.${emailPart(last)}`;
    const domain = faker.helpers.arrayElement(EMAIL_DOMAINS);
    let email = `${user}@${domain}`;
    for (let n = 2; emails.has(email); n++) {
      email = `${user}${n}@${domain}`;
    }
    emails.add(email);

    let phone = faker.helpers.replaceSymbols(pattern);
    for (let tries = 1; phones.has(phone); tries++) {
      if (tries === MAX_TRIES) {
        throw new Error(`Ran out of phone numbers for ${country}. Use smaller sizes.`);
      }
      phone = faker.helpers.replaceSymbols(pattern);
    }
    phones.add(phone);

    return { first, last, name: `${first} ${last}`, email, phone };
  };
}
