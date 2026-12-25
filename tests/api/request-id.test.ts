import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../../src/app.js';

describe('X-Request-Id', () => {
  it('is set on every response', async () => {
    const res = await request(app).get('/health');

    expect(res.headers['x-request-id']).toEqual(expect.any(String));
    expect(res.headers['x-request-id']).not.toBe('');
  });

  it('comes back unchanged when sent', async () => {
    const res = await request(app).get('/health').set('X-Request-Id', 'test-request-id');

    expect(res.headers['x-request-id']).toBe('test-request-id');
  });
});
