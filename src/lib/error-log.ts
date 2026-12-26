import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { ErrorLogEntry } from '../types/errors.types.js';
import { todayUtc } from './dates.js';
import { logger, redactSecrets } from './logger.js';

const ERRORS_DIR = path.resolve('logs/errors');

// One JSON line per error, in one file per UTC day. Never throws, so a full disk
// can't break the response.
export async function saveError(entry: ErrorLogEntry, dir: string = ERRORS_DIR): Promise<void> {
  try {
    const now = new Date();
    const line = JSON.stringify({ time: now.toISOString(), ...(redactSecrets(entry) as object) });
    await mkdir(dir, { recursive: true });
    await appendFile(path.join(dir, `${todayUtc(now)}.log`), `${line}\n`);
  } catch (err) {
    logger.error({ err }, 'Could not save the error to the errors file');
  }
}
