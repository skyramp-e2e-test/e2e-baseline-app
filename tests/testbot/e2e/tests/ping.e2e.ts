// Started from a Skyramp v1.3.56 contract draft:
// skyramp generate contract rest http://localhost:3000/api/ping --framework playwright --language javascript \
//   --method GET --response-data {"pong":true} --response-status-code 200

// Import of required libraries
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// Expected Response Body
const expectedPingGetResponseBody = `{
  "pong": true
}`;

async function getPing(client: SkyrampClient, headers: Record<string, string>) {
  // Execute Request
  return client.sendRequest({
    url: URL,
    path: '/api/ping',
    method: 'GET',
    headers: headers,
  });
}

function assertPong(response: Awaited<ReturnType<typeof getPing>>) {
  assert.strictEqual(response.statusCode, 200, 'status code');
  assert.ok(checkSchema(response, expectedPingGetResponseBody), 'schema should match');
  assert.strictEqual(getResponseValue(response, 'pong'), true, 'pong is the boolean true');
  assert.deepStrictEqual(JSON.parse(response.responseBody), { pong: true }, 'body is exactly {"pong": true}');
}

/** Signs in through POST /login (the app's seeded user) and returns the signed session cookie. */
async function signIn(): Promise<string> {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set');
  const res = await fetch(`${URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password }).toString(),
    redirect: 'manual',
  });
  assert.strictEqual(res.status, 303, 'login redirects');
  assert.strictEqual(res.headers.get('location'), '/items', 'login succeeded');
  const match = /(?:^|[\s,])session=([^;]+)/.exec(res.headers.get('set-cookie') || '');
  assert.ok(match, 'login sets the session cookie');
  return `session=${match[1]}`;
}

async function itemCount(): Promise<number> {
  const res = await fetch(`${URL}/api/items/count`);
  assert.strictEqual(res.status, 200, 'items count status');
  const body = await res.json();
  assert.strictEqual(typeof body.count, 'number', 'items count is a number');
  return body.count;
}

// contract test for /api/ping GET, anonymous
test('anonymous GET /api/ping answers 200 with exactly {"pong": true}', async () => {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();
  // No cookie, no Authorization header: an anonymous caller
  const pingGetResponse = await getPing(client, {});

  assertPong(pingGetResponse);
  const contentType = pingGetResponse.responseHeaders['Content-Type'] ?? pingGetResponse.responseHeaders['content-type'];
  assert.ok(String(contentType).startsWith('application/json'), `Content-Type is JSON, got ${contentType}`);
});

test('GET /api/ping answers the same with a valid or a tampered session cookie', async () => {
  const client = new SkyrampClient();
  const anonymous = await getPing(client, {});
  assertPong(anonymous);

  const cookie = await signIn();
  // The cookie really signs the user in, so the ping below is a signed-in request
  const me = await fetch(`${URL}/api/me`, { headers: { Cookie: cookie } });
  assert.strictEqual(me.status, 200, 'session cookie is valid');

  const signedIn = await getPing(client, { Cookie: cookie });
  assertPong(signedIn);
  assert.strictEqual(signedIn.statusCode, anonymous.statusCode, 'same status as anonymous');
  assert.deepStrictEqual(JSON.parse(signedIn.responseBody), JSON.parse(anonymous.responseBody), 'same body as anonymous');

  const tampered = await getPing(client, { Cookie: 'session=garbage' });
  assertPong(tampered);
});

test('GET /api/ping is idempotent and changes no items', async () => {
  const client = new SkyrampClient();
  const before = await itemCount();
  for (let i = 0; i < 3; i++) {
    assertPong(await getPing(client, {}));
  }
  assert.strictEqual(await itemCount(), before, 'items count unchanged after pinging');
});
