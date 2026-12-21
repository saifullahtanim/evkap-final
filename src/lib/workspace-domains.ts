import type { AccountRole } from "@/lib/account";

export type WorkspaceDomain = {
  role: AccountRole;
  loginPath: string;
  registrationPath: string;
};

const workspaceDomains: Record<string, WorkspaceDomain> = {
  "passenger.evkap.live": {
    role: "PASSENGER",
    loginPath: "/login/passenger",
    registrationPath: "/register/passenger",
  },
  "driver.evkap.live": {
    role: "DRIVER",
    loginPath: "/login/driver",
    registrationPath: "/register/driver",
  },
  "cadmin.evkap.live": {
    role: "COMMUNITY_ADMIN",
    loginPath: "/login/cadmin",
    registrationPath: "/register/community-admin",
  },
  "organization.evkap.live": {
    role: "SUPER_ADMIN",
    loginPath: "/login/organization",
    registrationPath: "/register/organization",
  },
};

const workspaceHostnamesByRole: Record<AccountRole, string> = {
  PASSENGER: "passenger.evkap.live",
  DRIVER: "driver.evkap.live",
  COMMUNITY_ADMIN: "cadmin.evkap.live",
  SUPER_ADMIN: "organization.evkap.live",
};

export function workspaceDomainForHostname(hostname: string): WorkspaceDomain | null {
  const normalizedHostname = hostname.trim().toLowerCase().replace(/:\d+$/, "");
  return workspaceDomains[normalizedHostname] ?? null;
}

export function workspaceHostnameForRole(role: AccountRole): string {
  return workspaceHostnamesByRole[role];
}

export function workspaceForRole(role: AccountRole): WorkspaceDomain {
  return workspaceDomains[workspaceHostnameForRole(role)];
}

export function workspaceForAuthPath(pathname: string): WorkspaceDomain | null {
  if (pathname === "/login/super-admin") return workspaceForRole("SUPER_ADMIN");
  if (pathname === "/login/community-admin") return workspaceForRole("COMMUNITY_ADMIN");
  return Object.values(workspaceDomains).find(
    (workspace) => pathname === workspace.loginPath || pathname === workspace.registrationPath,
  ) ?? null;
}

export function workspaceAuthPath(pathname: string, workspace: WorkspaceDomain): string | null {
  if (pathname === workspace.loginPath || pathname === workspace.registrationPath) return null;
  if (pathname === "/login" || pathname.startsWith("/login/")) return workspace.loginPath;
  if (pathname === "/register" || pathname.startsWith("/register/")) return workspace.registrationPath;
  return null;
}
