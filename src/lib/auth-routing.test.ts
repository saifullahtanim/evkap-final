import assert from "node:assert/strict";
import test from "node:test";
import { authPortalHref, workspaceDashboardHref } from "@/lib/auth-routing";
import { getSupabaseCookieOptions } from "@/lib/supabase-cookie-options";

test("keeps local auth links and workspace destinations on the local origin", () => {
  assert.equal(
    authPortalHref("/login"),
    process.env.NODE_ENV === "production" ? "https://accounts.evkap.live/login" : "/login",
  );
  assert.equal(workspaceDashboardHref("PASSENGER", "localhost:3000"), "/");
  assert.equal(workspaceDashboardHref("DRIVER", "127.0.0.1:3000"), "/");
});

test("sends production auth and role destinations to their configured hosts", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  Reflect.set(process.env, "NODE_ENV", "production");
  try {
    assert.equal(authPortalHref("/signup?role=PASSENGER"), "https://accounts.evkap.live/signup?role=PASSENGER");
    assert.equal(workspaceDashboardHref("SUPER_ADMIN", "accounts.evkap.live"), "https://organization.evkap.live/");
  } finally {
    if (previousNodeEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", previousNodeEnv);
  }
});

test("shares auth cookies across EVkap hosts but not localhost", () => {
  const evkapCookies = getSupabaseCookieOptions("accounts.evkap.live");
  assert.equal(evkapCookies.name, "evkap-auth-token");
  assert.equal(evkapCookies.domain, ".evkap.live");
  assert.equal(evkapCookies.secure, process.env.NODE_ENV === "production");
  assert.equal(getSupabaseCookieOptions("localhost:3000").domain, undefined);
});
