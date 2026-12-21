import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { EvkapDashboard } from "@/components/evkap-dashboard";
import { PublicHome } from "@/components/public-home";
import type { AccountRole } from "@/lib/account";
import { getSupabasePublicConfig } from "@/lib/supabase-config";
import { getSupabaseServerClient } from "@/lib/supabase-server";
import { isMainSiteHostname } from "@/lib/public-subdomains";
import { mainSiteHref } from "@/lib/auth-routing";
import { workspaceDomainForHostname } from "@/lib/workspace-domains";
import { dashboardTabForPath, dashboardTabsByRole } from "@/lib/dashboard-routes";

export const dynamic = "force-dynamic";

function isAccountRole(role: string): role is AccountRole {
  return ["PASSENGER", "DRIVER", "COMMUNITY_ADMIN", "SUPER_ADMIN"].includes(role);
}

export default async function Home() {
  const requestHeaders = await headers();
  const hostname = requestHeaders.get("x-evkap-hostname")
    ?? requestHeaders.get("x-forwarded-host")
    ?? requestHeaders.get("host")
    ?? "";
  const workspace = workspaceDomainForHostname(hostname);
  const requestedDashboardPath = requestHeaders.get("x-evkap-dashboard-path");
  const requestedTab = requestedDashboardPath ? dashboardTabForPath(requestedDashboardPath) : null;
  const initialTab = requestedTab ?? "Overview";
  const supabaseConfig = getSupabasePublicConfig();
  if (isMainSiteHostname(hostname)) return <PublicHome />;
  const loginPath = workspace?.loginPath ?? "/login";
  if (!supabaseConfig) {
    if (workspace) redirect(mainSiteHref("/"));
    return <PublicHome />;
  }

  const supabase = await getSupabaseServerClient();
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) redirect(`${loginPath}?auth=unavailable`);
  if (!session) {
    if (workspace) redirect(mainSiteHref("/"));
    return <PublicHome />;
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser(session.access_token);
  if (userError) redirect(`${loginPath}?auth=unavailable`);
  if (!user) {
    if (workspace) redirect(mainSiteHref("/"));
    return <PublicHome />;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile || !isAccountRole(profile.role)) {
    if (workspace) redirect(mainSiteHref("/"));
    redirect(`${loginPath}?profile=unavailable`);
  }
  if (workspace && profile.role !== workspace.role) {
    redirect(mainSiteHref("/"));
  }
  if (requestedTab && !dashboardTabsByRole[profile.role].includes(requestedTab)) {
    redirect("/home");
  }

  return (
    <EvkapDashboard
      initialTab={initialTab}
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
