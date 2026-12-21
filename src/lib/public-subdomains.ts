import { workspaceDomainForHostname } from "@/lib/workspace-domains";

export const MAIN_SITE_HOSTNAME = "evkap.live";
export const MAIN_SITE_URL = `https://${MAIN_SITE_HOSTNAME}`;
export const EXPLORE_HOSTNAME = "explore.evkap.live";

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

export function isMainSiteHostname(hostname: string) {
  const normalizedHostname = normalizeHostname(hostname);
  return normalizedHostname === MAIN_SITE_HOSTNAME || normalizedHostname === `www.${MAIN_SITE_HOSTNAME}`;
}

export function isExploreHostname(hostname: string) {
  return normalizeHostname(hostname) === EXPLORE_HOSTNAME;
}

export function isExploreAuthPath(pathname: string) {
  return pathname === "/login" || pathname.startsWith("/login/")
    || pathname === "/register" || pathname.startsWith("/register/");
}

export function shouldRedirectPublicInfo(hostname: string, pathname: string) {
  const normalizedHostname = normalizeHostname(hostname);
  const isApplicationHostname = isMainSiteHostname(normalizedHostname)
    || workspaceDomainForHostname(normalizedHostname) !== null;

  return isApplicationHostname && !isExploreHostname(normalizedHostname) && publicInfoPaths.has(pathname);
}
