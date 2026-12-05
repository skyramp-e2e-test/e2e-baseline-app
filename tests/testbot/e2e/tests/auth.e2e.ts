// Contract tests for sign-in: POST /login, GET /api/me, POST /logout, and the pages the app serves.
// Started from a Skyramp integration draft of login -> me -> logout. The Skyramp client does not follow
// redirects, so each 303 and its Location and Set-Cookie headers are read as the server sent them.
import { test, expect, SkyrampClient } from '@skyramp/skyramp';

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || 'http://localhost:3000';
const UI_URL = process.env.SKYRAMP_TEST_SERVICE_URL_UI || APP_URL;
const EMAIL = process.env.SKYRAMP_UI_USERNAME as string;
const PASSWORD = process.env.SKYRAMP_UI_PASSWORD as string;

const client = new SkyrampClient();

async function login(email: string, password: string) {
  const res = await client.sendRequest({
    url: APP_URL, path: '/login', method: 'POST', formParams: { email, password }, headers: {},
  });
  return { status: res.statusCode, headers: res.responseHeaders, cookies: res.cookies };
}

async function me(cookie?: string) {
  const res = await client.sendRequest({
    url: APP_URL, path: '/api/me', method: 'GET', headers: cookie ? { Cookie: cookie } : {},
  });
  return { status: res.statusCode, body: JSON.parse(res.responseBody) };
}

test('the seeded test user signs in and gets a session', async () => {
  const res = await login(EMAIL, PASSWORD);
  expect(res.status).toBe(303);
  expect(res.headers['Location']).toBe('/items');
  expect(res.headers['Set-Cookie']).toMatch(/^session=/);
  const who = await me(`session=${res.cookies.session}`);
  expect(who.status).toBe(200);
  expect(who.body).toStrictEqual({ email: 'test@example.com' });
});

test('a wrong password or unknown email does not sign in', async () => {
  for (const [email, password] of [[EMAIL, 'wrong'], ['nobody@example.com', PASSWORD]]) {
    const res = await login(email, password);
    expect.soft(res.status, email).toBe(303);
    expect.soft(res.headers['Location'], email).toBe('/login?error=1');
    expect.soft(res.headers['Set-Cookie'], email).toBeUndefined();
  }
});

test('the login email is matched ignoring case and surrounding spaces', async () => {
  const res = await login('  TEST@Example.com ', PASSWORD);
  expect(res.status).toBe(303);
  expect(res.headers['Location']).toBe('/items');
  expect(res.headers['Set-Cookie']).toMatch(/^session=/);
});

// The Skyramp client refuses to send invalid JSON, so the raw body goes through Playwright's request.
test('a malformed JSON login body is a client error, not a server error', async ({ request }) => {
  const res = await request.post(`${APP_URL}/login`, {
    headers: { 'Content-Type': 'application/json' }, data: '{bad', maxRedirects: 0,
  });
  expect(res.status()).toBe(400);
  expect(res.headers()['set-cookie']).toBeUndefined();
});

test('GET /api/me without a session answers 401', async () => {
  const res = await me();
  expect(res.status).toBe(401);
  expect(res.body).toStrictEqual({ error: 'Not signed in' });
});

test('GET /api/me refuses a tampered or unsigned session cookie', async () => {
  const signedIn = await login(EMAIL, PASSWORD);
  const value: string = signedIn.cookies.session;
  expect(value).toContain('test');
  const tampered = await me(`session=${value.replace('test', 'evil')}`);
  expect(tampered.status).toBe(401);
  expect(tampered.body).toStrictEqual({ error: 'Not signed in' });
  const unsigned = await me('session=admin@example.com');
  expect(unsigned.status).toBe(401);
  expect(unsigned.body).toStrictEqual({ error: 'Not signed in' });
});

test('POST /logout clears the session and redirects home', async ({ playwright }) => {
  // A request context keeps a cookie jar the way a browser does.
  const jar = await playwright.request.newContext({ baseURL: APP_URL });
  try {
    const signIn = await jar.post('/login', { form: { email: EMAIL, password: PASSWORD }, maxRedirects: 0 });
    expect(signIn.status()).toBe(303);
    expect((await jar.get('/api/me')).status()).toBe(200);
    const out = await jar.post('/logout', { maxRedirects: 0 });
    expect(out.status()).toBe(303);
    expect(out.headers()['location']).toBe('/');
    expect(out.headers()['set-cookie']).toMatch(/^session=;.*Expires=Thu, 01 Jan 1970/);
    const after = await jar.get('/api/me');
    expect(after.status()).toBe(401);
    expect(await after.json()).toStrictEqual({ error: 'Not signed in' });
  } finally {
    await jar.dispose();
  }
});

test('the Home, Login and Items pages and the stylesheet are served', async () => {
  const pages: Array<[string, string]> = [
    ['/', 'Home - E2E Baseline App'],
    ['/login', 'Login - E2E Baseline App'],
    ['/items', 'Items - E2E Baseline App'],
  ];
  for (const [p, title] of pages) {
    const res = await client.sendRequest({ url: UI_URL, path: p, method: 'GET', headers: {} });
    expect.soft(res.statusCode, p).toBe(200);
    expect.soft(res.responseBody, p).toContain(`<title>${title}</title>`);
  }
  const css = await client.sendRequest({ url: UI_URL, path: '/static/styles.css', method: 'GET', headers: {} });
  expect(css.statusCode).toBe(200);
  expect(css.responseHeaders['Content-Type']).toMatch(/^text\/css/);
});
