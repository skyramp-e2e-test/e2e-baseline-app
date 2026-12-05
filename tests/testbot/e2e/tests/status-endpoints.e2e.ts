// Contract tests for the public status routes: GET /api/ping, /api/uptime, /api/health/version, /api/time,
// and the existing /health, /healthz and catch-all 404 next to them.
// Started from a Skyramp contract draft for GET /api/ping.
import * as fs from 'fs';
import * as path from 'path';
import { test, expect, SkyrampClient } from '@skyramp/skyramp';

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || 'http://localhost:3000';
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const PACKAGE_VERSION: string = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'package.json'), 'utf8'),
).version;

const client = new SkyrampClient();

async function get(p: string, headers: Record<string, string> = {}) {
  const res = await client.sendRequest({ url: APP_URL, path: p, method: 'GET', headers });
  return { status: res.statusCode, headers: res.responseHeaders, body: JSON.parse(res.responseBody) };
}

test('anonymous GET /api/ping answers 200 with exactly {pong: true}', async () => {
  for (const p of ['/api/ping', '/api/ping?x=1']) {
    const res = await get(p);
    expect(res.status, p).toBe(200);
    expect(res.headers['Content-Type'], p).toMatch(/^application\/json/);
    expect(res.body, p).toStrictEqual({ pong: true });
  }
});

test('GET /api/ping ignores a tampered session cookie', async () => {
  const res = await get('/api/ping', { Cookie: 'session=s%3Afoo.bad' });
  expect(res.status).toBe(200);
  expect(res.body).toStrictEqual({ pong: true });
});

test('GET /api/uptime returns only a non-negative whole number of seconds', async () => {
  const res = await get('/api/uptime');
  expect(res.status).toBe(200);
  expect(Object.keys(res.body)).toStrictEqual(['seconds']);
  expect(Number.isInteger(res.body.seconds)).toBe(true);
  expect(res.body.seconds).toBeGreaterThanOrEqual(0);
});

test('GET /api/uptime advances with wall-clock time', async () => {
  const first = await get('/api/uptime');
  const t0 = Date.now();
  // Read until the server reports at least two more seconds, then compare with the client's elapsed time.
  let second = first;
  await expect.poll(async () => {
    second = await get('/api/uptime');
    return second.body.seconds;
  }, { timeout: 10000, intervals: [250] }).toBeGreaterThanOrEqual(first.body.seconds + 2);
  const elapsed = (Date.now() - t0) / 1000;
  const delta = second.body.seconds - first.body.seconds;
  expect(delta).toBeGreaterThanOrEqual(Math.floor(elapsed) - 1);
  expect(delta).toBeLessThanOrEqual(Math.ceil(elapsed) + 1);
  expect(second.body.seconds).toBeGreaterThan(first.body.seconds);
});

test('GET /api/health/version reports the package.json version', async () => {
  expect(PACKAGE_VERSION).toBe('1.0.0');
  const res = await get('/api/health/version');
  expect(res.status).toBe(200);
  expect(res.body).toStrictEqual({ version: PACKAGE_VERSION });
});

test('the app built from the Dockerfile starts and resolves package.json', async () => {
  const health = await get('/health');
  expect(health.status).toBe(200);
  expect(health.body).toStrictEqual({ status: 'ok' });
  const version = await get('/api/health/version');
  expect(version.status).toBe(200);
  expect(version.body).toStrictEqual({ version: '1.0.0' });
});

test('GET /api/time returns only an ISO-8601 UTC timestamp', async () => {
  const res = await get('/api/time');
  expect(res.status).toBe(200);
  expect(Object.keys(res.body)).toStrictEqual(['now']);
  expect(typeof res.body.now).toBe('string');
  expect(res.body.now).toMatch(ISO_UTC);
});

test('GET /api/time is the current time', async () => {
  const before = Date.now();
  const res = await get('/api/time');
  const after = Date.now();
  const now = Date.parse(res.body.now);
  expect(now).toBeGreaterThanOrEqual(before - 5000);
  expect(now).toBeLessThanOrEqual(after + 5000);
});

test('successive GET /api/time readings move forward', async () => {
  const first = await get('/api/time');
  await expect.poll(async () => Date.parse((await get('/api/time')).body.now), { timeout: 5000, intervals: [100] })
    .toBeGreaterThan(Date.parse(first.body.now));
});

test('undefined paths next to the new routes still get the JSON 404', async () => {
  const requests: Array<[string, string]> = [
    ['GET', '/api/health'],
    ['GET', '/api/health/version/x'],
    ['GET', '/api/pings'],
    ['GET', '/api/time/now'],
    ['POST', '/api/ping'],
  ];
  for (const [method, p] of requests) {
    const res = await client.sendRequest({ url: APP_URL, path: p, method, headers: {} });
    expect(res.statusCode, `${method} ${p}`).toBe(404);
    expect(JSON.parse(res.responseBody), `${method} ${p}`).toStrictEqual({ error: 'Not found' });
  }
});

// A GET with a malformed JSON body: the Skyramp client validates JSON bodies, so this uses Playwright's request.
test('a malformed JSON body on the new GET routes is not a server error', async ({ request }) => {
  const normal: Record<string, (body: unknown) => void> = {
    '/api/ping': (b) => expect(b).toStrictEqual({ pong: true }),
    '/api/uptime': (b: any) => expect(Number.isInteger(b.seconds)).toBe(true),
    '/api/health/version': (b) => expect(b).toStrictEqual({ version: '1.0.0' }),
    '/api/time': (b: any) => expect(b.now).toMatch(ISO_UTC),
  };
  for (const [p, check] of Object.entries(normal)) {
    await test.step(p, async () => {
      const res = await request.fetch(`${APP_URL}${p}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        data: '{bad',
      });
      expect.soft([200, 400], `${p} answered ${res.status()}`).toContain(res.status());
      if (res.status() === 200) check(await res.json());
    });
  }
});
