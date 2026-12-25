import { pino } from 'pino';
import { config } from '../config/index.js';

const SECRET_KEYS = new Set(['password', 'newPassword', 'currentPassword', 'passwordHash']);
const CENSOR = '[Redacted]';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Pino redact paths have no any-depth wildcard, so password-like keys are
// censored here, walking only plain objects and arrays.
export function redactSecrets(value: unknown, seen = new WeakSet<object>()): unknown {
  if (Array.isArray(value)) {
    if (seen.has(value)) return value;
    seen.add(value);
    return value.map((item) => redactSecrets(item, seen));
  }
  if (!isPlainObject(value)) return value;
  if (seen.has(value)) return value;
  seen.add(value);

  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = SECRET_KEYS.has(key) ? CENSOR : redactSecrets(item, seen);
  }
  return out;
}

export const logger = pino({
  level: config.LOG_LEVEL,
  redact: {
    paths: ['req.headers.cookie', 'res.headers["set-cookie"]'],
    censor: CENSOR,
  },
  formatters: {
    log: (obj) => redactSecrets(obj) as Record<string, unknown>,
  },
});
