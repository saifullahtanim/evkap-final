import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase-server";
import type { AccountRole } from "@/lib/account";

const accountRoles: AccountRole[] = ["PASSENGER", "DRIVER", "COMMUNITY_ADMIN", "SUPER_ADMIN"];

function isAccountRole(role: string | null): role is AccountRole {
  return role !== null && accountRoles.includes(role as AccountRole);
}

function roleLoginPath(role: AccountRole) {
  return `/login/${role.toLowerCase().replaceAll("_", "-")}`;
}

export async function GET(request: NextRequest) {
  const flow = request.nextUrl.searchParams.get("flow");
  const roleParameter = request.nextUrl.searchParams.get("role");
  const role = isAccountRole(roleParameter) ? roleParameter : null;
  const code = request.nextUrl.searchParams.get("code");
  if (role === "SUPER_ADMIN" && flow !== "recovery") {
    return NextResponse.redirect(new URL("/login/organization?social=failed", request.url));
  }
  const failurePath = flow === "recovery"
    ? "/login?reset=failed"
    : role ? `${roleLoginPath(role)}?social=failed` : "/login?social=failed";
  if (!code) {
    return NextResponse.redirect(new URL(failurePath, request.url));
  }

  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL(failurePath, request.url));
  }

  if (flow === "recovery") {
    return NextResponse.redirect(new URL("/auth/reset-password", request.url));
  }

  if (flow === "register" && role) {
    const registrationUrl = new URL("/register", request.url);
    registrationUrl.searchParams.set("social", "register");
    registrationUrl.searchParams.set("role", role);
    return NextResponse.redirect(registrationUrl);
  }

  if (flow === "login" && role) {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.redirect(new URL(`${roleLoginPath(role)}?social=failed`, request.url));
    }
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.redirect(new URL(`${roleLoginPath(role)}?social=failed`, request.url));
    }
    if (!profile || !profile.is_active) {
      const registrationUrl = new URL("/register", request.url);
      registrationUrl.searchParams.set("social", "register");
      registrationUrl.searchParams.set("role", role);
      return NextResponse.redirect(registrationUrl);
    }
    if (profile.role !== role) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.redirect(new URL(`${roleLoginPath(role)}?social=failed`, request.url));
    }
  }

  return NextResponse.redirect(new URL("/", request.url));
}
