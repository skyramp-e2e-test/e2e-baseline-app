// Started from a Skyramp integration draft (POST /api/items, then GET /api/items).
import { test, expect, SkyrampClient, uniqueSuffix } from '@skyramp/skyramp';
import { APP_URL, bodyOf, listItems } from '../support/app-api';

test('POST /api/items stores a trimmed name and GET /api/items lists it in id order', async () => {
    const client = new SkyrampClient();
    const name = uniqueSuffix("item");

    const itemsPostRequestBody: string = `{
        "name": "item-x"
    }`;
    const itemsPostResponse = await client.sendRequest({
        url: APP_URL,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": `  ${name}  ` },
    });

    expect(itemsPostResponse.statusCode, 'status code').toBe(201);
    const created = bodyOf(itemsPostResponse);
    expect(created.name, 'stored name is trimmed').toBe(name);
    expect(Number.isInteger(created.id), 'id is an integer').toBe(true);
    expect(Number.isNaN(Date.parse(created.created_at)), 'created_at is a date').toBe(false);

    const items = await listItems(client);
    expect(items, 'list contains the created item').toContainEqual(
        expect.objectContaining({ id: created.id, name }),
    );
    const ids = items.map((item) => item.id);
    for (let i = 1; i < ids.length; i++) {
        expect(ids[i], `ids ascending at ${i}`).toBeGreaterThan(ids[i - 1]);
    }
});

test('POST /api/items with a malformed JSON body is refused with 400, not a server error', async ({ request }) => {
    // The Skyramp client will not send a body that is not JSON, so this request goes through Playwright's client.
    const response = await request.post(`${APP_URL}/api/items`, {
        headers: { "Content-Type": "application/json" },
        data: '{"name": ',
    });
    expect(response.status(), 'status code').toBe(400);
});
