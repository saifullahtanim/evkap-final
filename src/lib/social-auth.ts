import type { AccountRole } from "@/lib/account";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { ACCOUNTS_URL, isEvkapHostname } from "@/lib/public-subdomains";

export type SocialProvider = "google" | "facebook";

export function startSocialAuth(
  provider: SocialProvider,
  role: AccountRole,
  flow: "login" | "register",
  origin: string,
) {
  const callbackOrigin = process.env.NODE_ENV === "production" && isEvkapHostname(new URL(origin).hostname)
    ? ACCOUNTS_URL
    : origin;
  const callbackUrl = new URL("/auth/callback", callbackOrigin);
  callbackUrl.searchParams.set("flow", flow);
  callbackUrl.searchParams.set("role", role);

  return getSupabaseBrowserClient().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: callbackUrl.toString(),
      ...(provider === "facebook" ? { scopes: "email" } : {}),
    },
  });
}
