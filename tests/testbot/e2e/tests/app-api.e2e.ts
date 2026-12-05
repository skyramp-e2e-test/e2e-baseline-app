// Contract tests for e2e-baseline-app's other routes: ping, health, items, pages and the 404 fallback
// (started from a Skyramp contract draft of GET /api/ping).
import assert from "assert";
import { test } from "@skyramp/skyramp";
import { send, json, header, itemsCount, itemsList, signIn, uniqueName } from "../support/app-api";

test.describe("GET /api/ping", () => {
  test("answers pong without and with a session", async () => {
    const anon = await send({ path: "/api/ping", method: "GET" });
    assert.strictEqual(anon.statusCode, 200, "status code");
    assert.ok((header(anon, "content-type") || "").includes("application/json"), "JSON content type");
    assert.deepStrictEqual(json(anon), { pong: true });

    const cookie = await signIn();
    const signedIn = await send({ path: "/api/ping", method: "GET", cookie });
    assert.strictEqual(signedIn.statusCode, 200, "status code signed in");
    assert.deepStrictEqual(json(signedIn), { pong: true });
  });

  test("POST is not routed and answers the JSON 404", async () => {
    const reply = await send({ path: "/api/ping", method: "POST", body: {} });
    assert.strictEqual(reply.statusCode, 404, "status code");
    assert.deepStrictEqual(json(reply), { error: "Not found" });
  });
});

test("GET /health and /healthz answer ok", async () => {
  for (const path of ["/health", "/healthz"]) {
    const reply = await send({ path, method: "GET" });
    assert.strictEqual(reply.statusCode, 200, `${path} status`);
    assert.deepStrictEqual(json(reply), { status: "ok" }, `${path} body`);
  }
});

test.describe("items API", () => {
  test("GET /api/items lists items with id, name, created_at in id order", async () => {
    const names = [uniqueName("list-a"), uniqueName("list-b")];
    for (const name of names) {
      const r = await send({ path: "/api/items", method: "POST", body: { name } });
      assert.strictEqual(r.statusCode, 201, "create status");
    }
    const list = await itemsList();
    assert.ok(Array.isArray(list), "list is an array");
    for (const item of list) {
      assert.ok(Number.isInteger(item.id), "id is an integer");
      assert.strictEqual(typeof item.name, "string", "name is a string");
      assert.ok(!Number.isNaN(Date.parse(item.created_at)), "created_at is a timestamp");
    }
    for (let i = 1; i < list.length; i++) assert.ok(list[i].id > list[i - 1].id, "ids ascend");
    const mine = names.map((n) => list.find((i) => i.name === n));
    assert.ok(mine[0] && mine[1], "both created items listed");
    assert.ok(mine[0]!.id < mine[1]!.id, "first created item listed first");
  });

  test("POST /api/items creates an item with a trimmed name", async () => {
    const name = uniqueName("item");
    const reply = await send({ path: "/api/items", method: "POST", body: { name: `  ${name}  ` } });
    assert.strictEqual(reply.statusCode, 201, "status code");
    const body = json(reply);
    assert.strictEqual(body.name, name, "name trimmed");
    assert.ok(Number.isInteger(body.id), "id is an integer");
    assert.ok(!Number.isNaN(Date.parse(body.created_at)), "created_at is a timestamp");
    const list = await itemsList();
    assert.ok(list.some((i) => i.id === body.id && i.name === name), "item listed with its id and name");
  });

  test("POST /api/items refuses a missing, blank or non-string name", async () => {
    const bad = [{}, { name: "" }, { name: "   " }, { name: 123 }, { name: null }];
    const sent: string[] = [];
    for (const body of bad) {
      const reply = await send({ path: "/api/items", method: "POST", body });
      assert.strictEqual(reply.statusCode, 400, `${JSON.stringify(body)} status`);
      assert.deepStrictEqual(json(reply), { error: "name is required" }, `${JSON.stringify(body)} body`);
      sent.push(JSON.stringify(body));
    }
    const list = await itemsList();
    assert.ok(!list.some((i) => i.name === "" || i.name.trim() === "" || i.name === "123" || i.name === "null"), "no refused name stored");
  });

  test("POST /api/items with a malformed JSON body is a client error and stores nothing", async () => {
    const c0 = await itemsCount();
    const reply = await send({ path: "/api/items", method: "POST", rawBody: "{bad" });
    assert.strictEqual(reply.statusCode, 400, "malformed JSON answered 400, not 500");
    const c1 = await itemsCount();
    assert.strictEqual(c1, c0, "nothing stored");
  });
});

test.describe("pages and fallback", () => {
  test("serves /, /login, /items and the stylesheet", async () => {
    for (const path of ["/", "/login", "/items"]) {
      const reply = await send({ path, method: "GET" });
      assert.strictEqual(reply.statusCode, 200, `${path} status`);
      assert.ok((header(reply, "content-type") || "").includes("text/html"), `${path} is HTML`);
      if (path === "/items") assert.ok(reply.responseBody.includes('data-testid="items-list"'), "items page holds the list");
    }
    const css = await send({ path: "/static/styles.css", method: "GET" });
    assert.strictEqual(css.statusCode, 200, "stylesheet status");
    assert.ok((header(css, "content-type") || "").includes("text/css"), "stylesheet is CSS");
  });
});
