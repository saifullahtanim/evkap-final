import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCOUNTS_HOSTNAME,
  EXPLORE_HOSTNAME,
  isAccountsAuthPath,
  isAccountsHostname,
  isEvkapHostname,
  isLocalDevelopmentHostname,
  isMainSiteHostname,
  isExploreAuthPath,
  isExploreHostname,
  shouldRedirectPublicInfo,
} from "@/lib/public-subdomains";

test("recognizes the explore host and redirects public information pages there", () => {
  assert.equal(isExploreHostname(` ${EXPLORE_HOSTNAME.toUpperCase()}:443 `), true);
  assert.equal(isMainSiteHostname("evkap.live"), true);
  assert.equal(isMainSiteHostname("www.evkap.live"), true);
  assert.equal(isMainSiteHostname("explore.evkap.live"), false);
  assert.equal(isAccountsHostname(`${ACCOUNTS_HOSTNAME}:443`), true);
  assert.equal(isAccountsHostname("passenger.evkap.live"), false);
  assert.equal(isLocalDevelopmentHostname("localhost:3000"), true);
  assert.equal(isLocalDevelopmentHostname("127.0.0.1:3000"), true);
  assert.equal(isLocalDevelopmentHostname("evkap.live"), false);
  assert.equal(isAccountsAuthPath("/login"), true);
  assert.equal(isAccountsAuthPath("/signup"), true);
  assert.equal(isAccountsAuthPath("/auth/callback"), true);
  assert.equal(isAccountsAuthPath("/"), false);
  assert.equal(isAccountsAuthPath("/not-a-portal-route"), false);
  assert.equal(isEvkapHostname("accounts.evkap.live"), true);
  assert.equal(isEvkapHostname("localhost:3000"), false);
  for (const pathname of ["/how-it-works", "/faq", "/terms", "/privacy", "/developers"]) {
    assert.equal(shouldRedirectPublicInfo("evkap.live", pathname), true);
  }
  assert.equal(shouldRedirectPublicInfo("cadmin.evkap.live", "/faq"), true);
  assert.equal(shouldRedirectPublicInfo("explore.evkap.live", "/faq"), false);
  assert.equal(shouldRedirectPublicInfo("localhost:3000", "/faq"), false);
});

test("recognizes login and registration paths on the explore host", () => {
  assert.equal(isExploreAuthPath("/login"), true);
  assert.equal(isExploreAuthPath("/register/passenger"), true);
  assert.equal(isExploreAuthPath("/signup"), true);
  assert.equal(isExploreAuthPath("/auth/callback"), false);
});
