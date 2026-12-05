// GET /health and GET /healthz. Started from a Skyramp contract draft.
import { test, expect } from '@skyramp/skyramp';
import { send } from '../support/app-api';

test('health and healthz both answer 200 with status ok', async () => {
  for (const path of ['/health', '/healthz']) {
    const res = await send('GET', path);
    expect(res.status, `${path} status code`).toBe(200);
    expect(res.json, `${path} body`).toStrictEqual({ status: 'ok' });
  }
});
