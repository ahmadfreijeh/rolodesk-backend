import { vi } from 'vitest';

// Tests run without a .env: give src/config the values it needs.
process.env.NODE_ENV ??= 'test';
process.env.PORT ??= '3000';
process.env.LOG_LEVEL ??= 'silent';
process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5432/rolodesk_test';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.FRONTEND_ORIGIN ??= 'http://localhost:3001';
process.env.JWT_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';

// Tests must not write to the real errors files.
vi.mock('../src/lib/error-log.js', () => ({ saveError: vi.fn() }));
