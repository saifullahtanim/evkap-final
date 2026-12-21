import type { AccountRole } from "@/lib/account";

export type DashboardTab =
  | "Overview"
  | "Live zones"
  | "My rides"
  | "Fleet"
  | "Routes & fares"
  | "Safety & SOS"
  | "Locations"
  | "Access requests";

const dashboardPathByTab: Record<DashboardTab, string> = {
  Overview: "/home",
  "Live zones": "/map",
  "My rides": "/rides",
  Fleet: "/fleet",
  "Routes & fares": "/routes",
  "Safety & SOS": "/safety",
  Locations: "/locations",
  "Access requests": "/access-requests",
};

const dashboardTabByPath: Record<string, DashboardTab> = {
  "/home": "Overview",
  "/map": "Live zones",
  "/rides": "My rides",
  "/fleet": "Fleet",
  "/routes": "Routes & fares",
  "/safety": "Safety & SOS",
  "/locations": "Locations",
  "/access-requests": "Access requests",
};

export const dashboardTabsByRole: Record<AccountRole, readonly DashboardTab[]> = {
  PASSENGER: ["Overview", "Live zones", "My rides", "Safety & SOS"],
  DRIVER: ["Overview", "Live zones", "My rides", "Safety & SOS"],
  COMMUNITY_ADMIN: ["Overview", "My rides", "Locations", "Access requests", "Fleet", "Routes & fares", "Safety & SOS"],
  SUPER_ADMIN: ["Overview", "My rides", "Locations", "Access requests", "Fleet", "Routes & fares", "Safety & SOS"],
};

export function dashboardPathForTab(tab: DashboardTab) {
  return dashboardPathByTab[tab];
}

export function dashboardTabForPath(pathname: string): DashboardTab | null {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  return dashboardTabByPath[normalizedPath] ?? null;
}
