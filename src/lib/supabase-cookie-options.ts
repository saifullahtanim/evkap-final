import type { CookieOptionsWithName } from "@supabase/ssr";
import { isEvkapHostname } from "@/lib/public-subdomains";

export function getSupabaseCookieOptions(hostname: string): CookieOptionsWithName {
  const sharedEvkapCookie = isEvkapHostname(hostname);
  return {
    name: "evkap-auth-token",
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && sharedEvkapCookie,
    ...(sharedEvkapCookie ? { domain: ".evkap.live" } : {}),
  };
}
