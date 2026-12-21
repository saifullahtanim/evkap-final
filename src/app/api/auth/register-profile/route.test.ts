import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "./route";

test("requires an authenticated account before creating an Organization profile", async () => {
  const response = await POST(new Request("http://localhost/api/auth/register-profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "org@example.com",
      fullName: "Organization Admin",
      requestedRole: "SUPER_ADMIN",
    }),
  }));

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), {
    error: "Authentication is required to finish registration.",
  });
});
