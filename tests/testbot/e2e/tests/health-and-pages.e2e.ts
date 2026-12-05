// Started from a Skyramp contract draft of GET /health.
import { test, expect } from "@skyramp/skyramp";
import { APP_URL, client, parseBody } from "../support/app-api";

test.describe("health checks, unknown routes and pages", () => {
  test("GET /health and GET /healthz answer 200 {status: ok}", async () => {
    for (const path of ["/health", "/healthz"]) {
      const response = await client.sendRequest({ url: APP_URL, path, method: "GET" });
      expect(response.statusCode, path).toBe(200);
      expect(parseBody(response), path).toEqual({ status: "ok" });
    }
  });
});
