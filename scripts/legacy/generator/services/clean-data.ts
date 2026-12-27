import { Faker, base, en, generateMersenne53Randomizer } from '@faker-js/faker';
import { CURRENCY_DECIMALS } from '../../../../src/lib/currency.js';
import { addDays } from '../../../../src/lib/dates.js';
import type {
  LegacyCleanData,
  LegacyClientRow,
  LegacyCompany,
  LegacyExpertRow,
  LegacyPerson,
  LegacyProjectRow,
  LegacyRegion,
  LegacySizes,
  LegacyTruthOwner,
} from '../../../../src/types/legacy.types.js';
import { COMPANIES } from '../constants/companies.js';
import {
  DUPLICATES_FROM,
  EXPORT_DATE,
  RECORDS_FROM,
  TERMS_MAX_DAYS_BACK,
  TERMS_UNTIL,
} from '../constants/dates.js';
import { AREAS, FIRM_TYPES, LEVELS, REGIONS, TOPICS } from '../constants/vocabulary.js';
import { EMAIL_DOMAINS, createPeople, createRegions, emailPart } from '../helpers/people.js';
import { createdTimes } from '../helpers/times.js';

// The old CRM numbered each kind of record from its own starting point.
const FIRST_ID = { experts: 100001, clients: 2001, projects: 30001 };

const OWNERS = 12;

function idAt(first: number, index: number): string {
  return String(first + index);
}

function employment(
  random: Faker,
  sector: string,
): { text: string; employers: LegacyCompany[]; latestTitle: string } {
  const sameSector = COMPANIES.filter((company) => company.sector === sector);
  const count = random.number.int({ min: 1, max: 4 });
  const roles: string[] = [];
  const employers: LegacyCompany[] = [];
  let latestTitle = '';

  // Newest role first. About 60% of experts still work in it.
  let end: string | null = random.datatype.boolean(0.6)
    ? null
    : addDays(EXPORT_DATE, -random.number.int({ min: 30, max: 1500 }));
  for (let i = 0; i < count; i++) {
    const start = addDays(end ?? EXPORT_DATE, -random.number.int({ min: 300, max: 2500 }));
    // Most people stay in their sector.
    const company = random.helpers.arrayElement(
      random.datatype.boolean(0.8) ? sameSector : COMPANIES,
    );
    const title = `${random.helpers.arrayElement(LEVELS)} of ${random.helpers.arrayElement(AREAS)}`;
    roles.push(`${start} to ${end ?? 'present'}: ${title} at ${company.name}`);
    employers.push(company);
    latestTitle ||= title;
    end = addDays(start, -random.number.int({ min: 1, max: 120 }));
  }
  return { text: roles.join('; '), employers, latestTitle };
}

function rate(random: Faker, region: LegacyRegion): string {
  const usd = random.number.int({ min: 15, max: 120 }) * 10;
  // Rounded to 5 units, as people quote rates.
  const amount = Math.round((usd * region.perUsd) / 5) * 5;
  return amount.toFixed(CURRENCY_DECIMALS.get(region.currency));
}

function buildExperts(
  count: number,
  random: Faker,
  regions: LegacyRegion[],
  person: (region: LegacyRegion) => LegacyPerson,
  names: LegacyCleanData['expertNames'],
): LegacyExpertRow[] {
  const created = createdTimes(random, count, RECORDS_FROM, DUPLICATES_FROM);
  return Array.from({ length: count }, (_, index) => {
    const region = random.helpers.arrayElement(regions);
    const { first, last, name, email, phone } = person(region);
    names.set(idAt(FIRST_ID.experts, index), { first, last });
    const mainSector = random.helpers.arrayElement(COMPANIES).sector;
    const { text, employers, latestTitle } = employment(random, mainSector);
    const sectors = [...new Set([mainSector, ...employers.map((company) => company.sector)])];
    const years = random.number.int({ min: 5, max: 35 });
    // Compliance is either recorded or not: both fields are set, or neither is.
    const recorded = random.datatype.boolean(0.9);
    return {
      expert_id: idAt(FIRST_ID.experts, index),
      name,
      email,
      phone,
      country: region.name,
      bio: `${latestTitle}, ${years} years in ${mainSector.toLowerCase()}. Knows ${random.helpers.arrayElement(TOPICS)} in ${random.helpers.arrayElement(REGIONS)}.`,
      hourly_rate: rate(random, region),
      currency: region.currency,
      sectors: sectors.join('; '),
      employment_history: text,
      terms_signed_date: recorded
        ? addDays(TERMS_UNTIL, -random.number.int({ min: 1, max: TERMS_MAX_DAYS_BACK }))
        : '',
      conflict_check: recorded ? (random.datatype.boolean(0.93) ? 'passed' : 'not passed') : '',
      created_at: created[index],
    };
  });
}

// About a third of the clients are real corporates, up to the length of the
// list. The rest are made-up consulting firms and funds.
function clientNames(
  count: number,
  random: Faker,
  regions: LegacyRegion[],
): { name: string; type: string }[] {
  const corporates = random.helpers
    .shuffle(COMPANIES)
    .slice(0, Math.floor(count / 3))
    .map((company) => ({ name: company.name, type: 'corporate' }));
  const taken = new Set<string>();
  const firms = Array.from({ length: count - corporates.length }, () => {
    const type = random.helpers.arrayElement(['consulting', 'fund'] as const);
    const partner = () => random.helpers.arrayElement(regions).faker.person.lastName();
    const suffix = random.helpers.arrayElement(FIRM_TYPES[type]);
    let partners = partner();
    // A taken name gets another partner, so this always ends.
    while (taken.has(`${partners} ${suffix}`)) {
      partners += ` & ${partner()}`;
    }
    const name = `${partners} ${suffix}`;
    taken.add(name);
    return { name, type };
  });
  return random.helpers.shuffle([...corporates, ...firms]);
}

function buildClients(
  count: number,
  random: Faker,
  regions: LegacyRegion[],
  person: (region: LegacyRegion) => LegacyPerson,
): LegacyClientRow[] {
  const created = createdTimes(random, count, RECORDS_FROM, EXPORT_DATE);
  return clientNames(count, random, regions).map(({ name, type }, index) => {
    const region = random.helpers.arrayElement(regions);
    const contacts: LegacyPerson[] = [];
    const wanted = random.number.int({ min: 1, max: 3 });
    while (contacts.length < wanted) {
      const contact = person(region);
      // Projects name their main contact, so names can't repeat in a client.
      if (!contacts.some((other) => other.name === contact.name)) {
        contacts.push(contact);
      }
    }
    const [first, second, third] = contacts;
    return {
      client_id: idAt(FIRST_ID.clients, index),
      name,
      type,
      contact_1_name: first.name,
      contact_1_email: first.email,
      contact_1_phone: first.phone,
      contact_2_name: second?.name ?? '',
      contact_2_email: second?.email ?? '',
      contact_2_phone: second?.phone ?? '',
      contact_3_name: third?.name ?? '',
      contact_3_email: third?.email ?? '',
      contact_3_phone: third?.phone ?? '',
      created_at: created[index],
    };
  });
}

// Each owner's email is made from their name, with no random draws, so adding
// it (TASK-030) left the rest of the clean data as it was.
function ownerEmails(owners: { first: string; last: string }[]): string[] {
  const taken = new Set<string>();
  return owners.map(({ first, last }, index) => {
    const user = `${emailPart(first)}.${emailPart(last)}`;
    const domain = EMAIL_DOMAINS[index % EMAIL_DOMAINS.length];
    let email = `${user}@${domain}`;
    for (let n = 2; taken.has(email); n++) {
      email = `${user}${n}@${domain}`;
    }
    taken.add(email);
    return email;
  });
}

function buildProjects(
  count: number,
  random: Faker,
  regions: LegacyRegion[],
  clients: LegacyClientRow[],
): { projects: LegacyProjectRow[]; owners: LegacyTruthOwner[] } {
  const created = createdTimes(random, count, RECORDS_FROM, EXPORT_DATE);
  const names = Array.from({ length: OWNERS }, () => {
    const { faker } = random.helpers.arrayElement(regions);
    return { first: faker.person.firstName(), last: faker.person.lastName() };
  });
  const emails = ownerEmails(names);
  const owners = names.map(({ first, last }, index) => ({
    name: `${first} ${last}`,
    email: emails[index],
    rowIds: [] as string[],
  }));
  const projects = Array.from({ length: count }, (_, index) => {
    const client = random.helpers.arrayElement(clients);
    const contacts = [client.contact_1_name, client.contact_2_name, client.contact_3_name];
    const sector = random.helpers.arrayElement(COMPANIES).sector;
    const restricted = random.helpers.arrayElements(
      COMPANIES.filter((company) => company.sector === sector),
      { min: 0, max: 3 },
    );
    const topic = random.helpers.arrayElement(TOPICS);
    const area = random.helpers.arrayElement(AREAS).toLowerCase();
    const projectId = idAt(FIRST_ID.projects, index);
    const contact = random.helpers.arrayElement(contacts.filter((name) => name !== ''));
    const owner = random.helpers.arrayElement(owners);
    owner.rowIds.push(projectId);
    return {
      project_id: projectId,
      client_id: client.client_id,
      main_contact: contact,
      owner: owner.name,
      owner_email: owner.email,
      brief: `${sector}, ${random.helpers.arrayElement(REGIONS)}: calls with former heads of ${area} about ${topic}.`,
      restricted_companies: restricted.map((company) => company.name).join('; '),
      // 1 to 20 credits, in half credits.
      call_budget: String(random.number.int({ min: 2, max: 40 }) / 2),
      status: random.datatype.boolean(0.3) ? 'Open' : 'Closed',
      created_at: created[index],
    };
  });
  // Owners who got no project aren't in the files, so they aren't in the truth.
  return { projects, owners: owners.filter(({ rowIds }) => rowIds.length > 0) };
}

// Clean, consistent data: every reference points at a real row. The mess is
// added on top of it (TASK-028, TASK-029).
export function buildCleanData(seed: number, sizes: LegacySizes): LegacyCleanData {
  const randomizer = generateMersenne53Randomizer(seed);
  const random = new Faker({ locale: [en, base], randomizer });
  const regions = createRegions(randomizer);
  const person = createPeople();

  const expertNames: LegacyCleanData['expertNames'] = new Map();
  const experts = buildExperts(sizes.experts, random, regions, person, expertNames);
  const clients = buildClients(sizes.clients, random, regions, person);
  const { projects, owners } = buildProjects(sizes.projects, random, regions, clients);
  return { experts, clients, projects, expertNames, owners };
}
