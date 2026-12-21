import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase-config";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.next();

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

  const { data: { user } } = await supabase.auth.getUser();
  if (!user && !isAuthPage && !isPublicPage) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.json|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg)$).*)"],
};
