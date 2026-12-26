import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveError } from '../../src/lib/error-log.js';
import type { ErrorLogEntry } from '../../src/types/errors.types.js';

vi.unmock('../../src/lib/error-log.js');

const entry: ErrorLogEntry = {
  requestId: 'req-1',
  method: 'POST',
  url: '/auth/login',
  status: 500,
  body: { email: 'a@b.test', password: 'secret-value' },
  error: { name: 'Error', message: 'boom', stack: 'Error: boom\n    at here' },
};

describe('saveError', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'errors-'));
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T23:59:00Z') });
  });

  afterEach(async () => {
    vi.useRealTimers();
    await rm(dir, { recursive: true });
  });

  it('adds one JSON line per error to the file of the UTC day', async () => {
    await saveError(entry, dir);
    await saveError(entry, dir);
    vi.setSystemTime(new Date('2026-12-27T00:01:00Z'));
    await saveError(entry, dir);

    expect((await readdir(dir)).sort()).toEqual(['2026-12-26.log', '2026-12-27.log']);
    const lines = (await readFile(path.join(dir, '2026-12-26.log'), 'utf8')).trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]!)).toMatchObject({ requestId: 'req-1', error: entry.error });
  });

  it('hides passwords', async () => {
    await saveError(entry, dir);
    const text = await readFile(path.join(dir, '2026-12-26.log'), 'utf8');
    expect(text).not.toContain('secret-value');
  });

  it("doesn't throw when the file can't be written", async () => {
    const file = path.join(dir, 'not-a-folder');
    await writeFile(file, '');
    await expect(saveError(entry, file)).resolves.toBeUndefined();
  });
});
