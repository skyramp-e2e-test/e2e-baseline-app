// GET /api/ping. Started from a Skyramp contract draft.
import { test, expect } from '@skyramp/skyramp';
import { header, send } from '../support/app-api';

test('ping without a session answers 200 with pong true', async () => {
  const res = await send('GET', '/api/ping');
  expect(res.status, 'status code').toBe(200);
  expect(header(res, 'content-type')).toContain('application/json');
  expect(res.json).toStrictEqual({ pong: true });
  expect(res.json.pong).toBe(true);
});
