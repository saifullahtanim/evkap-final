import type { AccountRole } from "@/lib/account";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

export type SocialProvider = "google" | "facebook";

export function startSocialAuth(
  provider: SocialProvider,
  role: AccountRole,
  flow: "login" | "register",
  origin: string,
) {
  const callbackUrl = new URL("/auth/callback", origin);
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
