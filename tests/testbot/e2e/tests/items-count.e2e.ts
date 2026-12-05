// Contract tests for GET /api/items/count: the count must equal the number of stored items.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { send, header, listItems, createItem, quietWindow, uniqueName } from "../support/app-api";

const expectedCountGetResponseBody = `{
    "count": 15
}`;

async function getCount(client: SkyrampClient): Promise<number> {
  const r: any = await client.sendRequest({ url: process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000", path: "/api/items/count", method: "GET" });
  assert.strictEqual(r.statusCode, 200, "status code");
  assert.ok(checkSchema(r, expectedCountGetResponseBody), "schema should match");
  return JSON.parse(r.responseBody).count;
}

test("count is an integer object equal to the GET /api/items length", async () => {
  const client = new SkyrampClient();
  const w = await quietWindow(client, () => send(client, { path: "/api/items/count", method: "GET" }));
  const r = w.value;
  assert.strictEqual(r.status, 200, "status code");
  assert.match(header(r, "content-type"), /^application\/json/, "Content-Type is JSON");
  assert.deepStrictEqual(Object.keys(r.json), ["count"], "only key is count");
  assert.ok(Number.isInteger(r.json.count), "count is an integer");
  assert.strictEqual(r.json.count, w.before.length, "count equals GET /api/items length");
});

test("count rises by exactly one after one item is created", async () => {
  const client = new SkyrampClient();
  let c0 = 0, c1 = 0, listed: any[] = [], name = "";
  for (let i = 0; i < 8; i++) {
    const before = await listItems(client);
    c0 = await getCount(client);
    name = uniqueName("count-probe");
    const created = await createItem(client, name);
    assert.strictEqual(created.status, 201, "POST /api/items status");
    c1 = await getCount(client);
    listed = await listItems(client);
    if (listed.length === before.length + 1) break;
  }
  assert.ok(listed.some((it) => it.name === name), "created item is listed");
  assert.strictEqual(c1, c0 + 1, "count rose by exactly one");
  assert.strictEqual(c1, listed.length, "count equals GET /api/items length after the insert");
});

test("count equals the items list length on repeated reads", async () => {
  const client = new SkyrampClient();
  const w = await quietWindow(client, async () => [await getCount(client), await getCount(client)]);
  const [first, second] = w.value;
  assert.strictEqual(first, w.before.length, "first count equals GET /api/items length");
  assert.strictEqual(second, w.before.length, "second count equals GET /api/items length");
});

test("count tracks several creates and ignores a refused create", async () => {
  const client = new SkyrampClient();
  const names: string[] = [];
  let steps: Array<[number, number]> = [];
  let final = 0, listed: any[] = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const before = await listItems(client);
    steps = [];
    let prev = await getCount(client);
    for (let i = 0; i < 3; i++) {
      const name = uniqueName(`count-seq-${i}`);
      names.push(name);
      assert.strictEqual((await createItem(client, name)).status, 201, "POST /api/items status");
      const next = await getCount(client);
      steps.push([prev, next]);
      prev = next;
    }
    final = prev;
    listed = await listItems(client);
    if (listed.length === before.length + 3) break;
  }
  for (const [i, [prev, next]] of steps.entries()) assert.strictEqual(next, prev + 1, `count after create ${i + 1} rose by exactly one`);
  assert.strictEqual(final, listed.length, "final count equals GET /api/items length");
  for (const name of names.slice(-3)) assert.ok(listed.some((it) => it.name === name), `${name} is listed`);

  const w = await quietWindow(client, async () => {
    const c0 = await getCount(client);
    const refused = await createItem(client, "   ");
    const c1 = await getCount(client);
    return { c0, refused, c1 };
  });
  assert.strictEqual(w.value.refused.status, 400, "whitespace name is refused");
  assert.strictEqual(w.value.c1, w.value.c0, "count unchanged after a refused create");
});

test("count is not one more than the listed items", async () => {
  const client = new SkyrampClient();
  const name = uniqueName("count-offbyone");
  assert.strictEqual((await createItem(client, name)).status, 201, "POST /api/items status");
  const w = await quietWindow(client, () => getCount(client));
  assert.ok(w.before.some((it) => it.name === name), "created item is listed");
  assert.notStrictEqual(w.value, w.before.length + 1, "count is not items.length + 1");
  assert.strictEqual(w.value, w.before.length, "count equals GET /api/items length");
});
