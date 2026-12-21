import { workspaceDomainForHostname } from "@/lib/workspace-domains";

export const MAIN_SITE_HOSTNAME = "evkap.live";
export const MAIN_SITE_URL = `https://${MAIN_SITE_HOSTNAME}`;
export const EXPLORE_HOSTNAME = "explore.evkap.live";
export const ACCOUNTS_HOSTNAME = "accounts.evkap.live";
export const ACCOUNTS_URL = `https://${ACCOUNTS_HOSTNAME}`;

const publicInfoPaths = new Set([
  "/how-it-works",
  "/how-it-works/",
  "/faq",
  "/faq/",
  "/terms",
  "/terms/",
  "/privacy",
  "/privacy/",
  "/developers",
  "/developers/",
]);

function normalizeHostname(hostname: string) {
  return hostname.trim().toLowerCase().replace(/:\d+$/, "");
}

export function isEvkapHostname(hostname: string) {
  const normalizedHostname = normalizeHostname(hostname);
  return normalizedHostname === MAIN_SITE_HOSTNAME || normalizedHostname.endsWith(`.${MAIN_SITE_HOSTNAME}`);
}

export function isAccountsHostname(hostname: string) {
  return normalizeHostname(hostname) === ACCOUNTS_HOSTNAME;
}

export function isLocalDevelopmentHostname(hostname: string) {
  const normalizedHostname = normalizeHostname(hostname);
  return normalizedHostname === "localhost" || normalizedHostname === "127.0.0.1";
}

export function isAccountsAuthPath(pathname: string) {
  return pathname === "/login" || pathname.startsWith("/login/")
    || pathname === "/register" || pathname.startsWith("/register/")
    || pathname === "/signup" || pathname.startsWith("/signup/")
    || pathname === "/auth/callback" || pathname === "/auth/reset-password";
}

export function isMainSiteHostname(hostname: string) {
  const normalizedHostname = normalizeHostname(hostname);
  return normalizedHostname === MAIN_SITE_HOSTNAME || normalizedHostname === `www.${MAIN_SITE_HOSTNAME}`;
}

export function isExploreHostname(hostname: string) {
  return normalizeHostname(hostname) === EXPLORE_HOSTNAME;
}

export function isExploreAuthPath(pathname: string) {
  return pathname === "/login" || pathname.startsWith("/login/")
    || pathname === "/register" || pathname.startsWith("/register/")
    || pathname === "/signup" || pathname.startsWith("/signup/");
}

export function shouldRedirectPublicInfo(hostname: string, pathname: string) {
  const normalizedHostname = normalizeHostname(hostname);
  const isApplicationHostname = isMainSiteHostname(normalizedHostname)
    || workspaceDomainForHostname(normalizedHostname) !== null;

  return isApplicationHostname && !isExploreHostname(normalizedHostname) && publicInfoPaths.has(pathname);
}
