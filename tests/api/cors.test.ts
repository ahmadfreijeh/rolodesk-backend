import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../../src/app.js';

const FRONTEND = 'http://localhost:3001';

describe('CORS', () => {
  it('answers a preflight from the frontend with 204, without a token', async () => {
    const res = await request(app)
      .options('/auth/me')
      .set('Origin', FRONTEND)
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(FRONTEND);
    expect(res.headers['access-control-allow-headers']).toBe('Content-Type,Authorization');
  });

  it('allows the frontend origin on a normal request', async () => {
    const res = await request(app).get('/health').set('Origin', FRONTEND);

    expect(res.headers['access-control-allow-origin']).toBe(FRONTEND);
  });

  it('does not allow another origin', async () => {
    const res = await request(app).get('/health').set('Origin', 'http://evil.example');

    expect(res.headers['access-control-allow-origin']).not.toBe('http://evil.example');
  });
});
