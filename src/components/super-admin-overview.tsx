"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, ChevronLeft, ChevronRight, RefreshCw, Search, ShieldCheck, Users } from "lucide-react";
import { apiUrl, getApiAccessToken } from "@/lib/api-client";
import type { AccountRole } from "@/lib/account";
import { useAuthLocale } from "@/components/auth-locale";

type RoleCounts = Record<AccountRole, { total: number; active: number }>;
type DirectoryMember = {
  id: string;
  society_id: string;
  society_name: string;
  role: AccountRole;
  full_name: string;
  email: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
};
type OverviewResponse = {
  error?: string;
  summary?: {
    totalAccounts: number;
    activeAccounts: number;
    inactiveAccounts: number;
    communities: { total: number; active: number };
    roles: RoleCounts;
  };
  members?: DirectoryMember[];
  directory?: { total: number; page: number; pageSize: number };
};

const roleLabels: Record<AccountRole, string> = {
  PASSENGER: "Passengers",
  DRIVER: "Drivers",
  COMMUNITY_ADMIN: "Community admins",
  SUPER_ADMIN: "Super admins",
};
const roleTitles: Record<AccountRole, string> = {
  PASSENGER: "Passenger",
  DRIVER: "Driver",
  COMMUNITY_ADMIN: "Community Admin",
  SUPER_ADMIN: "Super Admin",
};

export function SuperAdminOverview() {
  const { language, t } = useAuthLocale();
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [roleFilter, setRoleFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadOverview = useCallback(async (showLoading: boolean) => {
    if (showLoading) setIsLoading(true);
    setErrorMessage("");
    try {
      const accessToken = await getApiAccessToken();
      const params = new URLSearchParams({ page: String(page) });
      if (roleFilter) params.set("role", roleFilter);
      if (search) params.set("q", search);
      const response = await fetch(apiUrl(`/api/admin/overview?${params.toString()}`), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const result = await response.json() as OverviewResponse;
      if (!response.ok || !result.summary || !result.members || !result.directory) {
        throw new Error(result.error ?? "Network account information could not be loaded.");
      }
      setOverview(result);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Network account information could not be loaded.");
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, [page, roleFilter, search]);

  useEffect(() => {
    void loadOverview(true);
    const interval = window.setInterval(() => void loadOverview(false), 30000);
    return () => window.clearInterval(interval);
  }, [loadOverview]);

  const summary = overview?.summary;
  const directory = overview?.directory;
  const totalPages = Math.max(1, Math.ceil((directory?.total ?? 0) / (directory?.pageSize ?? 20)));

  return (
    <section className="super-admin-network">
      <header className="super-admin-network-header">
        <div>
          <span className="section-kicker">{t("EVKAP NETWORK")}</span>
          <h2>{t("Accounts & communities")}</h2>
          <p>{t("Manage accounts and communities across EVkap.")}</p>
        </div>
        <button className="button-outline" disabled={isLoading} onClick={() => void loadOverview(true)} type="button">
          <RefreshCw className={isLoading ? "spin" : ""} size={14} /> {t("Refresh")}
        </button>
      </header>

      {errorMessage && <p className="dashboard-error" role="alert">{t(errorMessage)}</p>}
      {summary && (
        <>
          <div className="network-summary-grid">
            <article className="network-summary-card network-summary-total">
              <span className="network-summary-icon"><Users size={17} /></span>
              <span className="network-summary-copy"><small>{t("Total accounts")}</small><strong>{summary.totalAccounts}</strong><em>{summary.activeAccounts} {t("active")} · {summary.inactiveAccounts} {t("inactive")}</em></span>
            </article>
            {(Object.keys(roleLabels) as AccountRole[]).map((role) => (
              <article className="network-summary-card" key={role}>
                <span className={`network-summary-icon role-icon-${role.toLowerCase()}`}><ShieldCheck size={17} /></span>
                <span className="network-summary-copy"><small>{t(roleLabels[role])}</small><strong>{summary.roles[role].total}</strong><em>{summary.roles[role].active} {t("active")}</em></span>
              </article>
            ))}
            <article className="network-summary-card">
              <span className="network-summary-icon network-community-icon"><Building2 size={17} /></span>
              <span className="network-summary-copy"><small>{t("Communities")}</small><strong>{summary.communities.total}</strong><em>{summary.communities.active} {t("active")}</em></span>
            </article>
          </div>

          <section className="panel network-directory">
            <div className="network-directory-toolbar">
              <div><h3>{t("Account directory")}</h3><p>{t("{count} matching accounts · updated every 30 seconds").replace("{count}", String(directory?.total ?? 0))}</p></div>
              <div className="network-directory-filters">
                <label className="network-search"><Search size={15} /><input aria-label={t("Search accounts")} onChange={(event) => setSearchInput(event.target.value)} placeholder={t("Search name, email or phone")} value={searchInput} /></label>
                <select aria-label={t("Filter by account role")} onChange={(event) => { setPage(1); setRoleFilter(event.target.value); }} value={roleFilter}>
                  <option value="">{t("All roles")}</option>
                  {(Object.keys(roleLabels) as AccountRole[]).map((role) => <option key={role} value={role}>{t(roleLabels[role])}</option>)}
                </select>
              </div>
            </div>
            <div className="table-scroll">
              <table className="network-account-table">
                <thead><tr><th>{t("NAME")}</th><th>{t("ROLE")}</th><th>{t("COMMUNITY")}</th><th>{t("CONTACT")}</th><th>{t("STATUS")}</th><th>{t("JOINED")}</th></tr></thead>
                <tbody>
                  {isLoading && !overview ? (
                    <tr><td className="network-empty-cell" colSpan={6}>{t("Loading network accounts…")}</td></tr>
                  ) : overview?.members?.length ? overview.members.map((member) => (
                    <tr key={member.id}>
                      <td><strong className="network-member-name">{member.full_name}</strong></td>
                      <td><span className={`network-role-badge role-${member.role.toLowerCase()}`}>{t(roleTitles[member.role])}</span></td>
                      <td>{member.society_name}</td>
                      <td><span className="network-contact">{member.email || "—"}<small>{member.phone || t("Phone unavailable")}</small></span></td>
                      <td><span className={`network-account-status ${member.is_active ? "status-active" : "status-inactive"}`}>{t(member.is_active ? "Active" : "Inactive")}</span></td>
                      <td>{new Date(member.created_at).toLocaleDateString(language === "bn" ? "bn-BD" : "en-US")}</td>
                    </tr>
                  )) : (
                    <tr><td className="network-empty-cell" colSpan={6}>{t(isLoading ? "Loading accounts…" : "No accounts match your search.")}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <footer className="network-directory-footer">
              <span>{t("Page {page} of {total}").replace("{page}", String(directory?.page ?? page)).replace("{total}", String(totalPages))}</span>
              <div>
                <button aria-label={t("Previous page")} className="button-outline" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button"><ChevronLeft size={15} /> {t("Previous")}</button>
                <button aria-label={t("Next page")} className="button-outline" disabled={page >= totalPages || isLoading} onClick={() => setPage((current) => current + 1)} type="button">{t("Next")} <ChevronRight size={15} /></button>
              </div>
            </footer>
          </section>
        </>
      )}
    </section>
  );
}
