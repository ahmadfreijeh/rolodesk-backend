import type {
  DuplicateExpert,
  DuplicateKind,
  ImportIssue,
  MatchRow,
} from '../../../../src/types/legacy-import.types.js';
import { isPhone } from './contacts.js';
import { issue } from './issues.js';
import { byLegacyId, deletions, oneLetterOff, plainName } from './matching.js';

const COLUMN: Record<DuplicateKind, string> = {
  duplicate_email: 'email',
  duplicate_phone: 'phone',
  duplicate_name: 'name',
};

const TEXT: Record<DuplicateKind, string> = {
  duplicate_email: 'Same email',
  duplicate_phone: 'Same phone',
  duplicate_name: 'Similar name',
};

function nameParts(text: string): { name: string; tokens: string[] } {
  const name = plainName(text);
  return { name, tokens: name === '' ? [] : name.split(' ') };
}

function duplicateExpertOf(row: MatchRow, at: number): DuplicateExpert {
  return {
    row,
    at,
    email: (row.values.email ?? '').trim().toLowerCase(),
    // A phone that isn't valid, such as one cut short, says nothing.
    phone: isPhone(row.values.phone ?? '') ? (row.values.phone ?? '').replace(/\D/g, '') : '',
    ...nameParts(row.values.name ?? ''),
  };
}

function isInitial(token: string): boolean {
  return /^\p{L}\.?$/u.test(token);
}

// The names with the first token moved to the end, once for each split.
function swapped(tokens: string[]): string[] {
  return tokens
    .slice(1)
    .map((_, at) => [...tokens.slice(at + 1), ...tokens.slice(0, at + 1)].join(' '));
}

// Keys for an initial in place of the first name: "j|graham". A full name
// gives one per split, since the first name may be more than one word.
function initialKeys(tokens: string[]): { full: string[]; initial: string | null } {
  if (tokens.length < 2) {
    return { full: [], initial: null };
  }
  if (isInitial(tokens[0])) {
    return { full: [], initial: `${tokens[0][0]}|${tokens.slice(1).join(' ')}` };
  }
  return {
    full: tokens.slice(1).map((_, at) => `${tokens[0][0]}|${tokens.slice(at + 1).join(' ')}`),
    initial: null,
  };
}

// The same after removing accents and case, first and last name swapped, an
// initial for the first name, or one letter off.
export function similarNames(a: string, b: string): boolean {
  const [x, y] = [nameParts(a), nameParts(b)];
  if (x.name === '' || y.name === '') {
    return false;
  }
  if (x.name === y.name || swapped(x.tokens).includes(y.name) || oneLetterOff(x.name, y.name)) {
    return true;
  }
  const [kx, ky] = [initialKeys(x.tokens), initialKeys(y.tokens)];
  return (
    (kx.initial !== null && ky.full.includes(kx.initial)) ||
    (ky.initial !== null && kx.full.includes(ky.initial))
  );
}

function kindsBetween(a: DuplicateExpert, b: DuplicateExpert): DuplicateKind[] {
  const kinds: DuplicateKind[] = [];
  if (a.email !== '' && a.email === b.email) {
    kinds.push('duplicate_email');
  }
  if (a.phone !== '' && a.phone === b.phone) {
    kinds.push('duplicate_phone');
  }
  if (similarNames(a.row.values.name ?? '', b.row.values.name ?? '')) {
    kinds.push('duplicate_name');
  }
  return kinds;
}

// Lookups of the rows seen so far, keeping the earliest for each key.
class Seen {
  private readonly byKey = new Map<string, DuplicateExpert[]>();

  add(key: string, expert: DuplicateExpert): void {
    const list = this.byKey.get(key);
    if (list === undefined) {
      this.byKey.set(key, [expert]);
    } else {
      list.push(expert);
    }
  }

  get(key: string): DuplicateExpert[] {
    return this.byKey.get(key) ?? [];
  }
}

// Likely duplicate experts (TASK-033). Each picked row is compared with the
// earlier rows (lower old CRM ID) given here, which must not be failed. A match
// is a guess on the later row, "merge into row X": cleaned is that row's
// import_rows id. All of a row's issues point at the one row it matches in the
// most ways, then the earliest. Returns the issues by row id.
export function findDuplicates(rows: MatchRow[]): Map<string, ImportIssue[]> {
  const experts = rows
    .toSorted((a, b) => byLegacyId(a.legacyId, b.legacyId))
    .map((row, at) => duplicateExpertOf(row, at));
  const seen = {
    email: new Seen(),
    phone: new Seen(),
    name: new Seen(),
    letter: new Seen(),
    full: new Seen(),
    initial: new Seen(),
  };
  const found = new Map<string, ImportIssue[]>();

  for (const expert of experts) {
    const keys = initialKeys(expert.tokens);
    if (expert.row.picked) {
      const candidates = new Set<DuplicateExpert>([
        ...seen.email.get(expert.email).slice(0, 1),
        ...seen.phone.get(expert.phone).slice(0, 1),
      ]);
      if (expert.name !== '') {
        for (const name of [expert.name, ...swapped(expert.tokens)]) {
          seen.name
            .get(name)
            .slice(0, 1)
            .forEach((one) => candidates.add(one));
        }
        for (const key of deletions(expert.name)) {
          seen.letter
            .get(key)
            .filter((one) => oneLetterOff(one.name, expert.name))
            .slice(0, 1)
            .forEach((one) => candidates.add(one));
        }
        if (keys.initial !== null) {
          seen.full
            .get(keys.initial)
            .slice(0, 1)
            .forEach((one) => candidates.add(one));
        }
        for (const key of keys.full) {
          seen.initial
            .get(key)
            .slice(0, 1)
            .forEach((one) => candidates.add(one));
        }
      }
      const best = [...candidates]
        .map((one) => ({ one, kinds: kindsBetween(expert, one) }))
        .filter(({ kinds }) => kinds.length > 0)
        .toSorted((a, b) => b.kinds.length - a.kinds.length || a.one.at - b.one.at)[0];
      if (best !== undefined) {
        const target = best.one.row;
        found.set(
          expert.row.id,
          best.kinds.map((kind) =>
            issue(
              COLUMN[kind],
              expert.row.values[COLUMN[kind]] ?? '',
              `${TEXT[kind]} as the expert with old CRM ID ${target.legacyId}: merge into that row.`,
              kind,
              target.id,
              false,
            ),
          ),
        );
      }
    }

    if (expert.email !== '') {
      seen.email.add(expert.email, expert);
    }
    if (expert.phone !== '') {
      seen.phone.add(expert.phone, expert);
    }
    if (expert.name !== '') {
      seen.name.add(expert.name, expert);
      for (const key of deletions(expert.name)) {
        seen.letter.add(key, expert);
      }
      keys.full.forEach((key) => seen.full.add(key, expert));
      if (keys.initial !== null) {
        seen.initial.add(keys.initial, expert);
      }
    }
  }
  return found;
}
