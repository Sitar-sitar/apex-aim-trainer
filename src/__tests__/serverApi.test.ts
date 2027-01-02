import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error server.js is plain ESM JavaScript
import { createApp } from '../../server.js';

describe('Express server stability and API endpoints', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let baseUrl = '';

  beforeAll(async () => {
    const app = createApp({ adminPasscode: 'test-pass-1234' });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('returns 200 JSON on /api/health with security headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const body = (await res.json()) as { status: string; service: string };
    expect(body).toEqual({ status: 'ok', service: 'apex-aim-trainer' });
  });

  it('returns JSON 404 for unknown /api/* routes instead of HTML', async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('API endpoint not found');
  });

  it('verifies admin passcode asynchronously and isolates rate limits by X-Forwarded-For IP', async () => {
    // Exhaust rate limit for client IP A (8 failures)
    for (let i = 0; i < 8; i++) {
      const failRes = await fetch(`${baseUrl}/api/admin/aim-assist/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '203.0.113.10',
        },
        body: JSON.stringify({ password: 'wrong' }),
      });
      expect(failRes.status).toBe(401);
    }

    // 9th attempt from IP A is rate-limited (429)
    const blockedRes = await fetch(`${baseUrl}/api/admin/aim-assist/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.10',
      },
      body: JSON.stringify({ password: 'test-pass-1234' }),
    });
    expect(blockedRes.status).toBe(429);

    // Client IP B is NOT affected by IP A's rate limit and succeeds
    const okRes = await fetch(`${baseUrl}/api/admin/aim-assist/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.20',
      },
      body: JSON.stringify({ password: 'test-pass-1234' }),
    });
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it('returns clean 400 JSON on malformed JSON request bodies', async () => {
    const res = await fetch(`${baseUrl}/api/admin/aim-assist/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
  });
});
