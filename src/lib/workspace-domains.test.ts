import assert from "node:assert/strict";
import test from "node:test";
import {
  workspaceAuthPath,
  workspaceDomainForHostname,
  workspaceForAuthPath,
  workspaceForRole,
  workspaceHostnameForRole,
} from "@/lib/workspace-domains";

test("maps each workspace subdomain to its role and auth routes", () => {
  const cases = [
    ["passenger.evkap.live", "PASSENGER", "/login/passenger", "/register/passenger"],
    ["driver.evkap.live", "DRIVER", "/login/driver", "/register/driver"],
    ["cadmin.evkap.live", "COMMUNITY_ADMIN", "/login/cadmin", "/register/community-admin"],
    ["organization.evkap.live", "SUPER_ADMIN", "/login/organization", "/register/organization"],
  ] as const;

  for (const [hostname, role, loginPath, registrationPath] of cases) {
    const workspace = workspaceDomainForHostname(hostname);
    assert.ok(workspace);
    assert.equal(workspace.role, role);
    assert.equal(workspaceHostnameForRole(role), hostname);
    assert.equal(workspaceForRole(role).role, role);
    assert.equal(workspaceForAuthPath(loginPath)?.role, role);
    assert.equal(workspaceForAuthPath(registrationPath)?.role, role);
    assert.equal(workspaceAuthPath("/login", workspace), loginPath);
    assert.equal(workspaceAuthPath("/register", workspace), registrationPath);
    assert.equal(workspaceAuthPath(loginPath, workspace), null);
    assert.equal(workspaceAuthPath(registrationPath, workspace), null);
  }
});

test("normalizes hostnames and leaves unrelated routes untouched", () => {
  const workspace = workspaceDomainForHostname(" PASSENGER.EVKAP.LIVE:443 ");
  assert.ok(workspace);
  assert.equal(workspaceAuthPath("/auth/callback", workspace), null);
  assert.equal(workspaceAuthPath("/terms", workspace), null);
  assert.equal(workspaceDomainForHostname("evkap.live"), null);
  assert.equal(workspaceDomainForHostname("www.evkap.live"), null);
  assert.equal(workspaceForAuthPath("/login/super-admin")?.role, "SUPER_ADMIN");
  assert.equal(workspaceForAuthPath("/login/community-admin")?.role, "COMMUNITY_ADMIN");
  assert.equal(workspaceForAuthPath("/login/cadmin")?.role, "COMMUNITY_ADMIN");
});
