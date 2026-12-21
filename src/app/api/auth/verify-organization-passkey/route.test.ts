import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "./route";

test("requires an authenticated Organization account before checking its passkey", async () => {
  const response = await POST(new Request("http://localhost/api/auth/verify-organization-passkey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ organizationPasskey: "private-org-key" }),
  }));

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Authentication is required." });
});
