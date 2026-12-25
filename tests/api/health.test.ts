import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../../src/app.js';

describe('GET /health', () => {
  it('returns 200 { status: "ok" } without a token', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('unknown URL', () => {
  it('returns 404 NotFound with the request ID', async () => {
    const res = await request(app).get('/no-such-route').set('X-Request-Id', 'abc-123');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NotFound', message: 'No route for GET /no-such-route', requestId: 'abc-123' },
    });
  });
});
