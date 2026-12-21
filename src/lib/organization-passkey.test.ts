import assert from "node:assert/strict";
import test from "node:test";
import { verifyOrganizationPasskey } from "./organization-passkey";

test("accepts only an exact configured organization passkey", () => {
  assert.equal(verifyOrganizationPasskey("638291", "638291"), true);
  assert.equal(verifyOrganizationPasskey("123456", "638291"), false);
  assert.equal(verifyOrganizationPasskey("private-org-key", ""), false);
});
