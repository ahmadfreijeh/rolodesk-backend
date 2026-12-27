import { parseArgs } from 'node:util';
import type { LegacyOptions } from '../../../../src/types/legacy.types.js';

// The random generator takes a 32-bit seed. A bigger one would be cut down
// silently, so two different seeds could give the same files.
const MAX_SEED = 2 ** 32 - 1;

function wholeNumber(name: string, text: string): number {
  const value = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(value)) {
    throw new Error(`--${name} must be a whole number, got "${text}".`);
  }
  return value;
}

// Reads the command line. Throws an Error with a plain message on bad input.
export function readOptions(args: string[]): LegacyOptions {
  const { values } = parseArgs({
    args,
    options: {
      seed: { type: 'string', default: '42' },
      experts: { type: 'string', default: '5000' },
      clients: { type: 'string', default: '200' },
      projects: { type: 'string', default: '500' },
      out: { type: 'string', default: 'legacy-data/' },
    },
  });
  const seed = wholeNumber('seed', values.seed);
  const sizes = {
    experts: wholeNumber('experts', values.experts),
    clients: wholeNumber('clients', values.clients),
    projects: wholeNumber('projects', values.projects),
  };
  if (seed > MAX_SEED) {
    throw new Error(`--seed can't be more than ${MAX_SEED}.`);
  }
  if (values.out === '') {
    throw new Error("--out can't be empty.");
  }
  if (sizes.projects > 0 && sizes.clients === 0) {
    throw new Error('--projects needs at least one client.');
  }
  return { seed, sizes, out: values.out };
}
