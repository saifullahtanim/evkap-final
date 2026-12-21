import assert from "node:assert/strict";
import test from "node:test";
import {
  EXPLORE_HOSTNAME,
  isExploreAuthPath,
  isExploreHostname,
  shouldRedirectPublicInfo,
} from "@/lib/public-subdomains";

test("recognizes the explore host and redirects public information pages there", () => {
  assert.equal(isExploreHostname(` ${EXPLORE_HOSTNAME.toUpperCase()}:443 `), true);
  for (const pathname of ["/how-it-works", "/faq", "/terms", "/privacy", "/developers"]) {
    assert.equal(shouldRedirectPublicInfo("evkap.live", pathname), true);
  }
  assert.equal(shouldRedirectPublicInfo("cadmin.evkap.live", "/faq"), true);
  assert.equal(shouldRedirectPublicInfo("explore.evkap.live", "/faq"), false);
  assert.equal(shouldRedirectPublicInfo("localhost:3000", "/faq"), false);
});

test("recognizes login and registration pages that should stay on the main host", () => {
  assert.equal(isExploreAuthPath("/login"), true);
  assert.equal(isExploreAuthPath("/register/passenger"), true);
  assert.equal(isExploreAuthPath("/auth/callback"), false);
});
