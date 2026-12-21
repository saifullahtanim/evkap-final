import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "./route";

test("requires an authenticated Organization admin to view reset requests", async () => {
  const response = await GET(new Request("http://localhost/api/admin/organization-password-resets"));

  assert.ok(response);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Authentication is required." });
});
