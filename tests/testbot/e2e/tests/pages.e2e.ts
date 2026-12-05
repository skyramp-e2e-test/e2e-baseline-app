// The home, login and items pages.
import { test, expect } from "@playwright/test";
import { SkyrampClient } from "@skyramp/skyramp";
import { APP_URL, authHeaders } from "./api-client";

test.describe("pages", () => {
  for (const [route, marker] of [
    ["/", undefined],
    ["/login", 'data-testid="login-form"'],
    ["/items", 'data-testid="add-item-form"'],
  ] as const) {
    test(`GET ${route} serves its HTML page`, async () => {
      const client = new SkyrampClient();
      const pageGetResponse = await client.sendRequest({
        url: APP_URL,
        path: route,
        method: "GET",
        headers: authHeaders(),
      });
      expect(pageGetResponse.statusCode).toBe(200);
      expect(pageGetResponse.responseHeaders?.["Content-Type"]).toContain("text/html");
      expect(pageGetResponse.responseBody).toContain("<html");
      if (marker) expect(pageGetResponse.responseBody).toContain(marker);
    });
  }
});
