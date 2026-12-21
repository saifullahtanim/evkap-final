import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  EXPLORE_HOSTNAME,
  isExploreAuthPath,
  isExploreHostname,
  isMainSiteHostname,
  MAIN_SITE_HOSTNAME,
  shouldRedirectPublicInfo,
} from "@/lib/public-subdomains";
import { getSupabasePublicConfig } from "@/lib/supabase-config";
import {
  workspaceAuthPath,
  workspaceDomainForHostname,
  workspaceForAuthPath,
  workspaceHostnameForRole,
} from "@/lib/workspace-domains";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.next();
  const hostname = request.headers.get("host") ?? request.nextUrl.hostname;
  const isExploreHost = isExploreHostname(hostname);

  if (isExploreHost && isExploreAuthPath(pathname)) {
    const mainAuthUrl = request.nextUrl.clone();
    mainAuthUrl.protocol = "https:";
    mainAuthUrl.hostname = MAIN_SITE_HOSTNAME;
    mainAuthUrl.port = "";
    return NextResponse.redirect(mainAuthUrl);
  }
  if (isExploreHost && pathname === "/") {
    const exploreHomeUrl = request.nextUrl.clone();
    exploreHomeUrl.pathname = "/how-it-works";
    return NextResponse.rewrite(exploreHomeUrl);
  }
  if (shouldRedirectPublicInfo(hostname, pathname)) {
    const exploreInfoUrl = request.nextUrl.clone();
    exploreInfoUrl.protocol = "https:";
    exploreInfoUrl.hostname = EXPLORE_HOSTNAME;
    exploreInfoUrl.port = "";
    return NextResponse.redirect(exploreInfoUrl);
  }

  const authWorkspace = workspaceForAuthPath(pathname);
  if (isMainSiteHostname(hostname) && authWorkspace) {
    const workspaceLoginUrl = request.nextUrl.clone();
    workspaceLoginUrl.protocol = "https:";
    workspaceLoginUrl.hostname = workspaceHostnameForRole(authWorkspace.role);
    workspaceLoginUrl.port = "";
    workspaceLoginUrl.pathname = pathname.startsWith("/register")
      ? authWorkspace.registrationPath
      : authWorkspace.loginPath;
    return NextResponse.redirect(workspaceLoginUrl);
  }

  const workspace = workspaceDomainForHostname(hostname);
  const workspacePath = workspace ? workspaceAuthPath(pathname, workspace) : null;
  if (workspacePath) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = workspacePath;
    return NextResponse.rewrite(rewriteUrl);
  }

  const isPublicPage = [
    "/",
    "/how-it-works",
    "/how-it-works/",
    "/terms",
    "/terms/",
    "/privacy",
    "/privacy/",
    "/faq",
    "/faq/",
    "/developers",
    "/developers/",
  ].includes(pathname);
  const isAuthPage = pathname === "/login" || pathname.startsWith("/login/")
    || pathname === "/register" || pathname.startsWith("/register/")
    || pathname === "/auth/callback" || pathname === "/auth/reset-password";
  const supabaseConfig = getSupabasePublicConfig();

  if (!supabaseConfig) {
    if (workspace && pathname === "/") {
      return NextResponse.rewrite(new URL(workspace.loginPath, request.url));
    }
    if (isAuthPage || isPublicPage) return NextResponse.next();
    return NextResponse.redirect(new URL("/login?setup=required", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseConfig.url, supabaseConfig.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const redirectWithAuthCookies = (url: URL) => {
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  const { data: { user } } = await supabase.auth.getUser();
  if (workspace && pathname === "/") {
    if (!user) return redirectWithAuthCookies(new URL(workspace.loginPath, request.url));

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (error || !profile?.is_active) {
      return redirectWithAuthCookies(new URL(`${workspace.loginPath}?workspace=unavailable`, request.url));
    }
    if (profile.role !== workspace.role) {
      return redirectWithAuthCookies(new URL(`${workspace.loginPath}?workspace=mismatch`, request.url));
    }
  }

  if (!user && !isAuthPage && !isPublicPage) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.json|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg)$).*)"],
};
