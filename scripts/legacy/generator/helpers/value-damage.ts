import type { Faker } from '@faker-js/faker';
import { CURRENCY_DECIMALS } from '../../../../src/lib/currency.js';
import { CURRENCY_STYLES } from '../constants/spellings.js';
import { typo } from './name-variants.js';
import { EMAIL_DOMAINS } from './people.js';

// Ways to damage one value. Each returns null if it can't apply.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Windows-1252 for the bytes 0x80 to 0x9F, where it differs from Latin-1. The
// five bytes it leaves undefined stay as they are.
const WINDOWS_1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

// "José" → "JosÃ©": UTF-8 text that was once read as Windows-1252. Written by
// hand because TextDecoder gives different results in some Node versions.
export function garble(text: string): string | null {
  if (/^\p{ASCII}*$/u.test(text)) {
    return null;
  }
  return [...Buffer.from(text, 'utf8')]
    .map((byte) =>
      byte >= 0x80 && byte <= 0x9f ? WINDOWS_1252[byte - 0x80] : String.fromCharCode(byte),
    )
    .join('');
}

export function strayWhitespace(random: Faker, text: string): string {
  return random.helpers.arrayElement([
    ` ${text}`,
    `${text}  `,
    `\t${text}`,
    // A non-breaking space, as pasted from a web page.
    `${text}\u00a0`,
    text.includes(' ') ? text.replace(' ', '   ') : `  ${text}`,
  ]);
}

export function invalidEmail(random: Faker, email: string): string {
  return random.helpers.arrayElement([
    email.replace('@', ''),
    email.replace('@', '@@'),
    email.replace('@', ' at '),
    email.replace(/\.[a-z]+$/i, ''),
    email.slice(0, email.indexOf('@') + 1),
  ]);
}

export function invalidPhone(random: Faker, phone: string): string {
  return random.helpers.arrayElement([
    // Cut off.
    phone.slice(0, 6).trim(),
    // A letter O typed for a digit.
    phone.replace(/\d(?=\D*$)/, 'O'),
    // The number pasted twice.
    `${phone}${phone.replace('+', '')}`,
  ]);
}

// '2019-03-04' in another style. Americans and Canadians put the month first,
// everyone else the day, so '03/04/2019' alone doesn't say which date it is.
export function otherDateFormat(random: Faker, date: string, country: string): string {
  const [year, month, day] = date.split('-');
  const slashes = ['United States', 'Canada'].includes(country)
    ? `${month}/${day}/${year}`
    : `${day}/${month}/${year}`;
  return random.helpers.arrayElement([slashes, `${Number(day)} ${monthName(month)} ${year}`]);
}

// A PM's email as someone typed it by hand: in another case, with a slip in
// the name, or on another domain. Returns null if the result is a real
// owner's email, which would then point at the wrong person.
export function closeEmail(
  random: Faker,
  style: 'case' | 'typo' | 'domain',
  email: string,
  realEmails: Set<string>,
): string | null {
  const [user, domain] = email.split('@');
  const variants = {
    case: () =>
      random.helpers.arrayElement([
        user.replace(/(^|\.)\p{L}/gu, (start) => start.toUpperCase()) + `@${domain}`,
        email.toUpperCase(),
      ]),
    typo: () => {
      const slip = typo(random, user);
      return slip === null ? null : `${slip}@${domain}`;
    },
    domain: () =>
      `${user}@${random.helpers.arrayElement(EMAIL_DOMAINS.filter((other) => other !== domain))}`,
  };
  const variant = variants[style]();
  return variant === null || realEmails.has(variant) ? null : variant;
}

export function impossibleDate(random: Faker, date: string): string {
  const year = date.slice(0, 4);
  return random.helpers.arrayElement([
    `31/02/${year}`,
    `${year}-02-30`,
    `${year}-13-${date.slice(8)}`,
    `31/11/${year}`,
    `00/00/${year}`,
  ]);
}

function monthName(month: string): string {
  return MONTHS[Number(month) - 1];
}

// '60000' → '60,000'. Zero cents are dropped, but three decimals are kept,
// as Kuwaitis write them.
function written(rate: string, currency: string): string {
  const [whole, decimals] = rate.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return CURRENCY_DECIMALS.get(currency) === 3 ? `${grouped}.${decimals}` : grouped;
}

export function rateWith(
  style: 'symbol' | 'code' | 'word',
  rate: string,
  currency: string,
): string {
  const pattern = style === 'code' ? `# ${currency}` : CURRENCY_STYLES[currency][style];
  // A function, because '$' has a special meaning in a replacement string.
  return pattern.replace('#', () => written(rate, currency));
}

// '4500.00' → '4.5k'. Only for amounts that lose nothing this way.
export function rateInThousands(rate: string): string | null {
  const amount = Number(rate);
  return amount >= 1000 && amount % 100 === 0 ? `${amount / 1000}k` : null;
}

// The same roles written another way. The company names are left as they are.
export function otherEmploymentStyle(random: Faker, text: string): string {
  const roles = text.split('; ').map((role) => {
    const [, start, end, rest] = role.match(/^(\S+) to (\S+): (.+)$/) as RegExpMatchArray;
    const at = rest.lastIndexOf(' at ');
    return { start, end, title: rest.slice(0, at), company: rest.slice(at + ' at '.length) };
  });
  const monthYear = (date: string, now: string) =>
    date === 'present' ? now : `${monthName(date.slice(5, 7))} ${date.slice(0, 4)}`;
  const slashed = (date: string) =>
    date === 'present' ? '' : `${date.slice(5, 7)}/${date.slice(0, 4)}`;
  const year = (date: string) => (date === 'present' ? 'now' : date.slice(0, 4));

  return random.helpers.arrayElement([
    () =>
      roles
        .map(
          ({ start, end, title, company }) =>
            `${title}, ${company} (${monthYear(start, '')} - ${monthYear(end, 'current')})`,
        )
        .join(' / '),
    // Company first, and the oldest role first.
    () =>
      roles
        .toReversed()
        .map(
          ({ start, end, title, company }) =>
            `${company}: ${title} ${slashed(start)}-${slashed(end)}`,
        )
        .join(' | '),
    // Years only.
    () =>
      roles
        .map(
          ({ start, end, title, company }) => `${title} @ ${company} ${year(start)}-${year(end)}`,
        )
        .join(', '),
  ])();
}
