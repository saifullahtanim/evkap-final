import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "./route";

test("checks an Organization passkey using only the server-side configured value", async () => {
  const previousCode = process.env.ORGANIZATION_SETUP_CODE;
  process.env.ORGANIZATION_SETUP_CODE = "638291";

  try {
    const matchingResponse = await POST(new Request("http://localhost/api/auth/check-organization-passkey", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationPasskey: "638291" }),
    }));
    assert.equal(matchingResponse.status, 200);
    assert.deepEqual(await matchingResponse.json(), { matches: true });

    const mismatchingResponse = await POST(new Request("http://localhost/api/auth/check-organization-passkey", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationPasskey: "123456" }),
    }));
    assert.equal(mismatchingResponse.status, 200);
    assert.deepEqual(await mismatchingResponse.json(), { matches: false });
  } finally {
    if (previousCode === undefined) delete process.env.ORGANIZATION_SETUP_CODE;
    else process.env.ORGANIZATION_SETUP_CODE = previousCode;
  }
});

test("rejects incomplete Organization passkeys", async () => {
  const response = await POST(new Request("http://localhost/api/auth/check-organization-passkey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ organizationPasskey: "12345" }),
  }));

  assert.equal(response.status, 400);
});

test("limits repeated passkey checks from the same client", async () => {
  let finalResponse: Response | undefined;
  for (let attempt = 0; attempt < 13; attempt += 1) {
    finalResponse = await POST(new Request("http://localhost/api/auth/check-organization-passkey", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.42",
      },
      body: JSON.stringify({ organizationPasskey: "123456" }),
    }));
  }

  assert.equal(finalResponse?.status, 429);
  assert.equal(finalResponse?.headers.get("Retry-After") !== null, true);
});
