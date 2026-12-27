import { Faker, base, en, generateMersenne53Randomizer } from '@faker-js/faker';
import type {
  LegacyClientRow,
  LegacyExpertRow,
  LegacyFile,
  LegacyLineDamageKind,
  LegacyLineDamages,
  LegacyMessyData,
  LegacyPlantedDefect,
  LegacyProjectRow,
  LegacyValueDefect,
} from '../../../../src/types/legacy.types.js';
import { LINES, MAX_LINE_SHARE, RATES, TEXT_COLUMN } from '../constants/damage.js';
import {
  CLIENT_TYPE_SPELLINGS,
  COUNTRY_SPELLINGS,
  SECTOR_SPELLINGS,
  STATUS_SPELLINGS,
} from '../constants/spellings.js';
import { inOfficeTime } from '../helpers/times.js';
import {
  closeEmail,
  garble,
  impossibleDate,
  invalidEmail,
  invalidPhone,
  otherDateFormat,
  otherEmploymentStyle,
  rateInThousands,
  rateWith,
  strayWhitespace,
} from '../helpers/value-damage.js';

const CONTACT_NAMES = ['contact_1_name', 'contact_2_name', 'contact_3_name'] as const;
const CONTACT_EMAILS = ['contact_1_email', 'contact_2_email', 'contact_3_email'] as const;
const CONTACT_PHONES = ['contact_1_phone', 'contact_2_phone', 'contact_3_phone'] as const;

// Adds bad values, broken references and rows to reject (TASK-029). Changes the
// rows and the defects in place, and returns the damage to do to whole lines
// when they are written. A value is damaged at most once, so each defect can
// still be seen in the file.
export function plantBadValues(seed: number, messy: LegacyMessyData): LegacyLineDamages {
  const random = new Faker({ locale: [en, base], randomizer: generateMersenne53Randomizer() });
  random.seed([seed, 29]);
  const { data, defects } = messy;

  // Values already changed, as file:row:column. A company name variant isn't
  // listed: it stays readable when the text around it is written another way.
  const changed = new Set(
    defects
      .filter(({ type }) => type.startsWith('duplicate_'))
      .map(({ file, rowId, column }) => `${file}:${rowId}:${column}`),
  );
  // Exact copies and the row they copy stay as they are, or they wouldn't be exact.
  const exactCopies = new Set(
    defects.filter(({ type }) => type === 'duplicate_exact').map(({ rowId }) => rowId),
  );
  const keep = new Set(
    messy.people
      .filter(({ rowIds }) => rowIds.some((id) => exactCopies.has(id)))
      .flatMap(({ rowIds }) => rowIds)
      .map((id) => `experts.csv:${id}`),
  );

  const spelling = (spellings: Record<string, string[]>) => (value: string) =>
    random.helpers.arrayElement(spellings[value]);

  function record(defect: LegacyPlantedDefect): void {
    defects.push(defect);
    changed.add(`${defect.file}:${defect.rowId}:${defect.column}`);
  }

  function damageValues<Row extends object>(
    file: LegacyFile,
    rows: Row[],
    idOf: (row: Row) => string,
    kinds: LegacyValueDefect<Row>[],
  ): void {
    for (const { type, rate, columns, change, reject } of kinds) {
      for (const row of rows) {
        const rowId = idOf(row);
        if (keep.has(`${file}:${rowId}`) || !random.datatype.boolean(rate)) {
          continue;
        }
        for (const column of random.helpers.shuffle(columns)) {
          const cleanValue = String(row[column]);
          if (cleanValue === '' || changed.has(`${file}:${rowId}:${column}`)) {
            continue;
          }
          const value = change(cleanValue, row);
          if (value !== null && value !== cleanValue) {
            Object.assign(row, { [column]: value });
            record({ file, rowId, type, column, cleanValue, reject });
            break;
          }
        }
      }
    }
  }

  const missing = () => '';
  const garbled = { type: 'garbled_text', rate: RATES.garbled, change: garble };
  const whitespace = {
    type: 'stray_whitespace',
    rate: RATES.whitespace,
    change: (value: string) => strayWhitespace(random, value),
  };
  const badEmail = {
    type: 'invalid_email',
    rate: RATES.invalidEmail,
    change: (value: string) => invalidEmail(random, value),
  };
  const badPhone = {
    type: 'invalid_phone',
    rate: RATES.invalidPhone,
    change: (value: string) => invalidPhone(random, value),
  };

  // Staff in several offices typed times by hand or from their own clock, some
  // with the time zone and some without.
  const timeZones = (['offset', 'name', 'none'] as const).map((style) => ({
    type: `time_zone_${style}`,
    rate: RATES.timeZone,
    columns: ['created_at' as const],
    change: (value: string) => inOfficeTime(random, value, style),
  }));

  const expertId = (row: LegacyExpertRow) => row.expert_id;
  const clientId = (row: LegacyClientRow) => row.client_id;
  const projectId = (row: LegacyProjectRow) => row.project_id;

  damageValues('experts.csv', data.experts, expertId, [
    ...timeZones,
    {
      type: 'date_format',
      rate: RATES.dateFormat,
      columns: ['terms_signed_date'],
      // Before the countries drift, so the country can still be read here.
      change: (value, row) => otherDateFormat(random, value, row.country),
    },
    {
      type: 'impossible_date',
      rate: RATES.impossibleDate,
      columns: ['terms_signed_date'],
      change: (value) => impossibleDate(random, value),
    },
    // Kept: the expert can be asked by email.
    { type: 'missing_name', rate: RATES.missingName, columns: ['name'], change: missing },
    // Rejected: there is no way to reach the expert and check the rest.
    {
      type: 'missing_email',
      rate: RATES.missingEmail,
      columns: ['email'],
      change: missing,
      reject: true,
    },
    { ...badEmail, columns: ['email'] },
    { type: 'missing_phone', rate: RATES.missingPhone, columns: ['phone'], change: missing },
    { ...badPhone, columns: ['phone'] },
    {
      type: 'rate_thousands',
      rate: RATES.rateStyle,
      columns: ['hourly_rate'],
      change: rateInThousands,
    },
    ...(['symbol', 'code', 'word'] as const).map((style) => ({
      type: `rate_${style}`,
      rate: RATES.rateStyle,
      columns: ['hourly_rate' as const],
      change: (value: string, row: LegacyExpertRow) => rateWith(style, value, row.currency),
    })),
    { type: 'rate_blank', rate: RATES.rateBlank, columns: ['hourly_rate'], change: missing },
    {
      type: 'employment_format',
      rate: RATES.employmentStyle,
      columns: ['employment_history'],
      change: (value) => otherEmploymentStyle(random, value),
    },
    {
      type: 'drifted_picklist',
      rate: RATES.drift,
      columns: ['country'],
      change: spelling(COUNTRY_SPELLINGS),
    },
    {
      type: 'drifted_picklist',
      rate: RATES.drift,
      columns: ['sectors'],
      // One of the expert's sectors.
      change: (value) => {
        const sector = random.helpers.arrayElement(value.split('; '));
        return value.replace(sector, spelling(SECTOR_SPELLINGS)(sector));
      },
    },
    { ...garbled, columns: ['name'] },
    { ...whitespace, columns: ['name', 'email', 'phone', 'country'] },
  ]);

  damageValues('clients.csv', data.clients, clientId, [
    ...timeZones,
    {
      type: 'missing_email',
      rate: RATES.missingEmail,
      columns: [...CONTACT_EMAILS],
      change: missing,
    },
    { ...badEmail, columns: [...CONTACT_EMAILS] },
    {
      type: 'missing_phone',
      rate: RATES.missingPhone,
      columns: [...CONTACT_PHONES],
      change: missing,
    },
    { ...badPhone, columns: [...CONTACT_PHONES] },
    {
      type: 'drifted_picklist',
      rate: RATES.drift,
      columns: ['type'],
      change: spelling(CLIENT_TYPE_SPELLINGS),
    },
    { ...garbled, columns: ['name', ...CONTACT_NAMES] },
    { ...whitespace, columns: ['name', ...CONTACT_NAMES, ...CONTACT_EMAILS] },
  ]);

  const ownerEmails = new Set(messy.owners.map(({ email }) => email));
  // Clients deleted long ago, with IDs from before the oldest one left.
  const firstClient = Math.min(...data.clients.map((row) => Number(row.client_id)));
  damageValues('projects.csv', data.projects, projectId, [
    ...timeZones,
    {
      type: 'missing_client',
      rate: RATES.missingClient,
      columns: ['client_id'],
      change: () => String(firstClient - random.number.int({ min: 1, max: 900 })),
    },
    {
      type: 'drifted_picklist',
      rate: RATES.drift,
      columns: ['status'],
      change: spelling(STATUS_SPELLINGS),
    },
    { ...garbled, columns: ['main_contact', 'owner'] },
    { ...whitespace, columns: ['main_contact', 'owner'] },
    // PMs typed their own email by hand, so the same PM's email varies (TASK-030).
    ...(['case', 'typo', 'domain'] as const).map((style) => ({
      type: `owner_email_${style}`,
      rate: RATES.ownerEmail,
      columns: ['owner_email' as const],
      change: (value: string) => closeEmail(random, style, value, ownerEmails),
    })),
  ]);

  const damages: LegacyLineDamages = {
    'experts.csv': new Map(),
    'clients.csv': new Map(),
    'projects.csv': new Map(),
  };
  const usedClients = new Set(data.projects.map((row) => row.client_id));

  function damageLines<Row extends object>(
    file: LegacyFile,
    rows: Row[],
    idColumn: keyof Row & string,
  ): void {
    const waiting = random.helpers
      .shuffle(rows)
      .filter((row) => !keep.has(`${file}:${String(row[idColumn])}`));

    // Takes the next row where none of the columns has been changed yet.
    const take = (columns: string[], fits: (rowId: string) => boolean = () => true) => {
      const at = waiting.findIndex((row) => {
        const rowId = String(row[idColumn]);
        return fits(rowId) && columns.every((column) => !changed.has(`${file}:${rowId}:${column}`));
      });
      return at === -1 ? undefined : waiting.splice(at, 1)[0];
    };

    for (const [kind, wanted] of Object.entries(LINES[file])) {
      const count = Math.min(wanted, Math.floor(rows.length * MAX_LINE_SHARE));
      for (let i = 0; i < count; i++) {
        const column = kind === 'no_id' ? idColumn : TEXT_COLUMN[file];
        const row = take(
          [column],
          // A client that projects point at keeps its ID. Without it, those
          // projects would be broken too, and nothing would say so.
          (rowId) => !(kind === 'no_id' && file === 'clients.csv' && usedClients.has(rowId)),
        );
        if (row) {
          const rowId = String(row[idColumn]);
          const reject = kind === 'no_id';
          damages[file].set(rowId, { kind: kind as LegacyLineDamageKind, column });
          record({
            file,
            rowId,
            type: reject ? `reject_${kind}` : kind,
            column,
            cleanValue: String(row[column as keyof Row]),
            reject,
          });
        }
      }
    }
  }

  damageLines('experts.csv', data.experts, 'expert_id');
  damageLines('clients.csv', data.clients, 'client_id');
  damageLines('projects.csv', data.projects, 'project_id');
  return damages;
}
