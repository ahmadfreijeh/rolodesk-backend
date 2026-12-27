import { tidySpaces } from './text.js';

// Without accents or case, and with single spaces: "  José  García" → "jose garcia".
export function plainName(text: string): string {
  return tidySpaces(text.normalize('NFD').replace(/\p{M}/gu, '')).toLowerCase();
}

// True if b is a with one letter dropped, added, changed, or swapped with the
// next one.
export function oneLetterOff(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) {
    return false;
  }
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start++;
  }
  const [restA, restB] = [a.slice(start), b.slice(start)];
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA.length >= 2 &&
      restA[0] === restB[1] &&
      restA[1] === restB[0] &&
      restA.slice(2) === restB.slice(2))
  );
}

// a, and a with each one letter dropped. Two texts one letter apart always
// share one of these.
export function deletions(text: string): string[] {
  const keys = new Set([text]);
  for (let at = 0; at < text.length; at++) {
    keys.add(text.slice(0, at) + text.slice(at + 1));
  }
  return [...keys];
}

// Old CRM IDs in order: as numbers when both are whole numbers, else as text.
export function byLegacyId(a: string | null, b: string | null): number {
  const [x, y] = [a ?? '', b ?? ''];
  if (/^\d+$/.test(x) && /^\d+$/.test(y) && x.length !== y.length) {
    return x.length - y.length;
  }
  return x < y ? -1 : x > y ? 1 : 0;
}
