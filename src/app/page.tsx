import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { EvkapDashboard } from "@/components/evkap-dashboard";
import { PublicHome } from "@/components/public-home";
import type { AccountRole } from "@/lib/account";
import { getSupabasePublicConfig } from "@/lib/supabase-config";
import { getSupabaseServerClient } from "@/lib/supabase-server";
import { isMainSiteHostname } from "@/lib/public-subdomains";

export const dynamic = "force-dynamic";

function isAccountRole(role: string): role is AccountRole {
  return ["PASSENGER", "DRIVER", "COMMUNITY_ADMIN", "SUPER_ADMIN"].includes(role);
}

export default async function Home() {
  const hostname = (await headers()).get("host") ?? "";
  if (isMainSiteHostname(hostname)) return <PublicHome />;
  if (!getSupabasePublicConfig()) return <PublicHome />;

  const supabase = await getSupabaseServerClient();
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) redirect("/login?auth=unavailable");
  if (!session) return <PublicHome />;

  const { data: { user }, error: userError } = await supabase.auth.getUser(session.access_token);
  if (userError) redirect("/login?auth=unavailable");
  if (!user) return <PublicHome />;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile || !isAccountRole(profile.role)) redirect("/login?profile=unavailable");

  return (
    <EvkapDashboard
      profile={{
        id: profile.id,
        fullName: profile.full_name,
        email: profile.email ?? user.email ?? "",
        phone: profile.phone ?? "",
        role: profile.role,
        profileExists: true,
      }}
    />
  );
}
