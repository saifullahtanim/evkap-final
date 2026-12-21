import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  ACCOUNTS_HOSTNAME,
  EXPLORE_HOSTNAME,
  isAccountsAuthPath,
  isAccountsHostname,
  isExploreAuthPath,
  isExploreHostname,
  isLocalDevelopmentHostname,
  isMainSiteHostname,
  MAIN_SITE_HOSTNAME,
  shouldRedirectPublicInfo,
} from "@/lib/public-subdomains";
import { getSupabasePublicConfig } from "@/lib/supabase-config";
import { getSupabaseCookieOptions } from "@/lib/supabase-cookie-options";
import { mainSiteHref } from "@/lib/auth-routing";
import { dashboardTabForPath } from "@/lib/dashboard-routes";
import {
  workspaceAuthPath,
  workspaceDomainForHostname,
  workspaceForAuthPath,
} from "@/lib/workspace-domains";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.next();
  const hostname = request.headers.get("host") ?? request.nextUrl.hostname;
  const isExploreHost = isExploreHostname(hostname);

  if (isExploreHost && isExploreAuthPath(pathname)) {
    const mainAuthUrl = request.nextUrl.clone();
    if (process.env.NODE_ENV === "production") {
      mainAuthUrl.protocol = "https:";
      mainAuthUrl.hostname = ACCOUNTS_HOSTNAME;
      mainAuthUrl.port = "";
    } else {
      mainAuthUrl.protocol = "https:";
      mainAuthUrl.hostname = MAIN_SITE_HOSTNAME;
      mainAuthUrl.port = "";
    }
    mainAuthUrl.pathname = pathname.startsWith("/register") || pathname.startsWith("/signup") ? "/signup" : "/login";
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

  if (
    isAccountsHostname(hostname)
    && (pathname === "/login" || pathname === "/register" || pathname === "/signup")
    && request.nextUrl.searchParams.get("role") === "SUPER_ADMIN"
  ) {
    const organizationUrl = request.nextUrl.clone();
    organizationUrl.pathname = pathname === "/login" ? "/login/organization" : "/register/organization";
    organizationUrl.searchParams.delete("role");
    return NextResponse.redirect(organizationUrl);
  }

  if (isAccountsHostname(hostname) && pathname === "/signup") {
    const signupUrl = request.nextUrl.clone();
    signupUrl.pathname = "/register";
    return NextResponse.rewrite(signupUrl);
  }
  if (isAccountsHostname(hostname) && !isAccountsAuthPath(pathname)) {
    return NextResponse.redirect(new URL(mainSiteHref("/"), request.url));
  }

  const authWorkspace = workspaceForAuthPath(pathname);
  const isAuthRoute = pathname === "/login" || pathname.startsWith("/login/")
    || pathname === "/register" || pathname.startsWith("/register/")
    || pathname === "/signup" || pathname.startsWith("/signup/")
    || pathname === "/auth/callback" || pathname === "/auth/reset-password";
  if (isMainSiteHostname(hostname) && isAuthRoute && process.env.NODE_ENV === "production") {
    const portalUrl = request.nextUrl.clone();
    portalUrl.protocol = "https:";
    portalUrl.hostname = ACCOUNTS_HOSTNAME;
    portalUrl.port = "";
    const organizationRoleRequested = request.nextUrl.searchParams.get("role") === "SUPER_ADMIN";
    const organizationLoginRequested = pathname.startsWith("/login") && organizationRoleRequested;
    const organizationRegistrationRequested = (pathname.startsWith("/register") || pathname.startsWith("/signup"))
      && (organizationRoleRequested || authWorkspace?.role === "SUPER_ADMIN");
    if (organizationLoginRequested) {
      portalUrl.pathname = "/login/organization";
      portalUrl.searchParams.delete("role");
    } else if (organizationRegistrationRequested) {
      portalUrl.pathname = "/register/organization";
      portalUrl.searchParams.delete("role");
    } else if (pathname.startsWith("/register") || pathname.startsWith("/signup")) portalUrl.pathname = "/signup";
    else if (pathname.startsWith("/auth/")) portalUrl.pathname = pathname;
    else if (authWorkspace) portalUrl.pathname = authWorkspace.loginPath;
    else portalUrl.pathname = "/login";
    if (authWorkspace && authWorkspace.role !== "SUPER_ADMIN" && pathname.startsWith("/register")) {
      portalUrl.searchParams.set("role", authWorkspace.role);
    }
    return NextResponse.redirect(portalUrl);
  }

  const workspace = workspaceDomainForHostname(hostname);
  const workspacePath = workspace ? workspaceAuthPath(pathname, workspace) : null;
  if (workspacePath) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = workspacePath;
    return NextResponse.rewrite(rewriteUrl);
  }

  if (workspace && pathname === "/") {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/home";
    return NextResponse.redirect(homeUrl);
  }

  if ((workspace || isLocalDevelopmentHostname(hostname)) && dashboardTabForPath(pathname)) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/";
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-evkap-hostname", hostname);
    requestHeaders.set("x-evkap-dashboard-path", pathname);
    return NextResponse.rewrite(dashboardUrl, { request: { headers: requestHeaders } });
  }

  if (pathname === "/") {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-evkap-hostname", hostname);
    requestHeaders.delete("x-evkap-dashboard-path");
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const isPublicPage = [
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

  if (isPublicPage || isAuthPage) return NextResponse.next();

  const supabaseConfig = getSupabasePublicConfig();

  if (!supabaseConfig) {
    return NextResponse.redirect(new URL("/login?setup=required", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseConfig.url, supabaseConfig.key, {
    cookieOptions: getSupabaseCookieOptions(hostname),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    if (workspaceDomainForHostname(hostname)) {
      return NextResponse.redirect(new URL(mainSiteHref("/"), request.url));
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.json|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg)$).*)"],
};
