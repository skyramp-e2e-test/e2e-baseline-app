// POST /api/items and GET /api/items. Started from a Skyramp integration draft (POST item, GET items).
import { test, expect } from '@skyramp/skyramp';
import { getCount, send } from '../support/app-api';

test('a malformed JSON body is refused with 400, not a server error', async () => {
  const before = await getCount();
  const res = await send('POST', '/api/items', {
    body: '{bad',
    headers: { 'Content-Type': 'application/json' },
  });
  expect(res.status, 'status code').toBe(400);
  const after = await getCount();
  expect(after.json.count).toBe(before.json.count);
});
