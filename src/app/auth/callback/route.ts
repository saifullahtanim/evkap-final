import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase-server";
import type { AccountRole } from "@/lib/account";
import { ACCOUNTS_HOSTNAME } from "@/lib/public-subdomains";
import { workspaceDashboardHref } from "@/lib/auth-routing";

const accountRoles: AccountRole[] = ["PASSENGER", "DRIVER", "COMMUNITY_ADMIN", "SUPER_ADMIN"];

function isAccountRole(role: string | null): role is AccountRole {
  return role !== null && accountRoles.includes(role as AccountRole);
}

export async function GET(request: NextRequest) {
  const flow = request.nextUrl.searchParams.get("flow");
  const roleParameter = request.nextUrl.searchParams.get("role");
  const role = isAccountRole(roleParameter) ? roleParameter : null;
  const code = request.nextUrl.searchParams.get("code");
  const callbackHostname = request.headers.get("host") ?? request.nextUrl.hostname;
  const portalRedirect = (pathname: string, redirectRole?: AccountRole) => {
    const url = request.nextUrl.clone();
    url.search = "";
    if (process.env.NODE_ENV === "production") {
      url.protocol = "https:";
      url.hostname = ACCOUNTS_HOSTNAME;
      url.port = "";
    }
    url.pathname = pathname;
    if (redirectRole) url.searchParams.set("role", redirectRole);
    return url;
  };
  const loginFailureUrl = (redirectRole?: AccountRole) => {
    const url = portalRedirect("/login", redirectRole);
    url.searchParams.set("social", "failed");
    return url;
  };
  if (role === "SUPER_ADMIN" && flow !== "recovery") {
    return NextResponse.redirect(loginFailureUrl(role));
  }
  if (!code) {
    if (flow === "recovery") {
      const url = portalRedirect("/login");
      url.searchParams.set("reset", "failed");
      return NextResponse.redirect(url);
    }
    return NextResponse.redirect(loginFailureUrl(role ?? undefined));
  }

  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    if (flow === "recovery") {
      const url = portalRedirect("/login");
      url.searchParams.set("reset", "failed");
      return NextResponse.redirect(url);
    }
    return NextResponse.redirect(loginFailureUrl(role ?? undefined));
  }

  if (flow === "recovery") {
    return NextResponse.redirect(portalRedirect("/auth/reset-password"));
  }

  if (flow === "register" && role) {
    const registrationUrl = portalRedirect("/signup");
    registrationUrl.searchParams.set("social", "register");
    registrationUrl.searchParams.set("role", role);
    return NextResponse.redirect(registrationUrl);
  }

  if (flow === "login" && role) {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.redirect(loginFailureUrl(role));
    }
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.redirect(loginFailureUrl(role));
    }
    if (!profile || !profile.is_active) {
      const registrationUrl = portalRedirect("/signup");
      registrationUrl.searchParams.set("social", "register");
      registrationUrl.searchParams.set("role", role);
      return NextResponse.redirect(registrationUrl);
    }
    if (profile.role !== role) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.redirect(loginFailureUrl(role));
    }
    return NextResponse.redirect(workspaceDashboardHref(role, callbackHostname));
  }

  return NextResponse.redirect(portalRedirect("/login"));
}
