// Contract test for the e2e-repo-3 label service health route.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { send, LABELS_URL } from "../support/app-api";

test("label service GET /health answers 200 {status: ok}", async () => {
  const client = new SkyrampClient();
  const r = await send(client, { url: LABELS_URL, path: "/health", method: "GET" });
  assert.strictEqual(r.status, 200, "status");
  assert.deepStrictEqual(r.json, { status: "ok" }, "body");
});
