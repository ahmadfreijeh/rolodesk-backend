import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { app } from '../../src/app.js';
import { RuleBroken, errorHandler, fromZodError } from '../../src/errors/index.js';
import { saveError } from '../../src/lib/error-log.js';
import { logger } from '../../src/lib/logger.js';

// Test-only app with routes that throw, using the real error handler.
const testApp = express();
testApp.use(pinoHttp({ logger, genReqId: () => 'test-id' }));
testApp.get('/rule-broken', () => {
  throw new RuleBroken('Budget is used up');
});
testApp.get('/zod', () => {
  const result = z.object({ name: z.string() }).safeParse({ name: 1 });
  if (!result.success) throw fromZodError(result.error);
});
testApp.get('/unknown', () => {
  throw new Error('db password is hunter2');
});
testApp.use(errorHandler);

describe('errorHandler', () => {
  it('returns 422 RuleBroken in the error shape', async () => {
    const res = await request(testApp).get('/rule-broken');

    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      error: { code: 'RuleBroken', message: 'Budget is used up', requestId: 'test-id' },
    });
  });

  it('returns 400 ValidationError with issues from fromZodError', async () => {
    const res = await request(testApp).get('/zod');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'ValidationError',
      message: 'Invalid input',
      requestId: 'test-id',
    });
    expect(res.body.error.issues).toEqual([{ path: 'name', message: expect.any(String) }]);
  });

  it('returns 500 InternalError with a generic message and no details', async () => {
    const res = await request(testApp).get('/unknown');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'InternalError', message: 'Something went wrong', requestId: 'test-id' },
    });
    expect(res.text).not.toContain('hunter2');
  });
});

describe('saving errors to the errors file', () => {
  beforeEach(() => {
    vi.mocked(saveError).mockClear();
  });

  it.each([
    ['/rule-broken', 422, 'Budget is used up'],
    ['/unknown', 500, 'db password is hunter2'],
  ])('saves the full error once: %s', async (url, status, message) => {
    await request(testApp).get(url);

    expect(saveError).toHaveBeenCalledOnce();
    expect(saveError).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'test-id',
        method: 'GET',
        url,
        status,
        error: expect.objectContaining({ message, stack: expect.stringContaining(message) }),
      }),
    );
  });

  it('never saves the raw body of malformed JSON', async () => {
    await request(app)
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"password":"hunter2" oops');

    expect(saveError).toHaveBeenCalledOnce();
    expect(JSON.stringify(vi.mocked(saveError).mock.calls)).not.toContain('hunter2');
  });
});

describe('body parsing through src/app.ts', () => {
  it('returns 400 ValidationError for malformed JSON', async () => {
    const res = await request(app)
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{"bad json');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'ValidationError',
      message: 'Invalid JSON',
      issues: [],
    });
  });

  it('returns 400 ValidationError for a too-large body', async () => {
    const res = await request(app)
      .post('/health')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: 'x'.repeat(200 * 1024) }));

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'ValidationError',
      message: 'Body too large',
      issues: [],
    });
  });
});
