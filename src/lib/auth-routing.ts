import type { AccountRole } from "@/lib/account";
import { ACCOUNTS_URL, MAIN_SITE_URL, isEvkapHostname } from "@/lib/public-subdomains";
import { workspaceHostnameForRole } from "@/lib/workspace-domains";

export function authPortalHref(pathname: string) {
  const normalizedPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return process.env.NODE_ENV === "production"
    ? new URL(normalizedPath, ACCOUNTS_URL).toString()
    : normalizedPath;
}

export function mainSiteHref(pathname: string) {
  const normalizedPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return process.env.NODE_ENV === "production"
    ? new URL(normalizedPath, MAIN_SITE_URL).toString()
    : normalizedPath;
}

export function workspaceDashboardHref(role: AccountRole, currentHostname: string) {
  return process.env.NODE_ENV === "production" && isEvkapHostname(currentHostname)
    ? `https://${workspaceHostnameForRole(role)}/`
    : "/";
}
