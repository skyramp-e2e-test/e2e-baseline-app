// Sign-in, /api/me and sign-out. Started from a Skyramp integration draft (POST /login, GET /api/me).
import { test, expect } from '@skyramp/skyramp';
import { header, send } from '../support/app-api';

// The seeded account the app's setup creates (also given to the run as SKYRAMP_UI_USERNAME/PASSWORD).
const EMAIL = process.env.SKYRAMP_UI_USERNAME || 'test@example.com';
const PASSWORD = process.env.SKYRAMP_UI_PASSWORD as string;

const form = (email: string, password: string) =>
  send('POST', '/login', {
    body: new URLSearchParams({ email, password }).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });

function sessionFrom(setCookie: string | undefined): string | undefined {
  const m = /(?:^|\n|,\s*)session=([^;]*)/.exec(setCookie ?? '');
  return m ? m[1] : undefined;
}

test('signing in with the seeded account redirects to /items and /api/me reports the email', async () => {
  const res = await form(EMAIL, PASSWORD);
  expect(res.status, 'status code').toBe(303);
  expect(header(res, 'location')).toBe('/items');
  const session = sessionFrom(header(res, 'set-cookie'));
  expect(session, 'session cookie').toBeTruthy();

  const me = await send('GET', '/api/me', { cookies: { session: session as string } });
  expect(me.status, 'status code').toBe(200);
  expect(me.json).toStrictEqual({ email: 'test@example.com' });
});

test('a malformed JSON sign-in body is refused with 400, not a server error', async () => {
  const res = await send('POST', '/login', {
    body: '{bad',
    headers: { 'Content-Type': 'application/json' },
  });
  expect(res.status, 'status code').toBe(400);
});
