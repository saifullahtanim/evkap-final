"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Check, ChevronLeft, ChevronRight, RefreshCw, Search, ShieldCheck, Users, X } from "lucide-react";
import { apiUrl, getApiAccessToken } from "@/lib/api-client";
import type { AccountRole } from "@/lib/account";
import { SimulatedFleetPanel } from "@/components/simulated-fleet-panel";
import { useAuthLocale } from "@/components/auth-locale";
import type { SimulationCommunity } from "@/lib/fleet-simulation";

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
  type PasswordResetRequest = {
    id: string;
    user_id: string;
    full_name: string;
    email: string;
    requested_at: string;
  };
  type PasswordResetRequestsResponse = {
    error?: string;
    requests?: PasswordResetRequest[];
  };

const roleLabels: Record<AccountRole, string> = {
  PASSENGER: "Passengers",
  DRIVER: "Drivers",
  COMMUNITY_ADMIN: "Community admins",
  SUPER_ADMIN: "Organization admins",
};
const roleTitles: Record<AccountRole, string> = {
  PASSENGER: "Passenger",
  DRIVER: "Driver",
  COMMUNITY_ADMIN: "Community Admin",
  SUPER_ADMIN: "Organization",
};

export function SuperAdminOverview({
  simulationCommunities,
  simulationError,
}: {
  simulationCommunities: SimulationCommunity[];
  simulationError: string;
}) {
  const { language, t } = useAuthLocale();
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [roleFilter, setRoleFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [isLoadingResetRequests, setIsLoadingResetRequests] = useState(true);
  const [resetRequestError, setResetRequestError] = useState("");
  const [processingResetId, setProcessingResetId] = useState("");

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

  const loadResetRequests = useCallback(async (showLoading: boolean) => {
    if (showLoading) setIsLoadingResetRequests(true);
    setResetRequestError("");
    try {
      const accessToken = await getApiAccessToken();
      const response = await fetch(apiUrl("/api/admin/organization-password-resets"), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const result = await response.json() as PasswordResetRequestsResponse;
      if (!response.ok || !result.requests) {
        throw new Error(result.error ?? "Organization password reset requests could not be loaded.");
      }
      setResetRequests(result.requests);
    } catch (error) {
      setResetRequestError(error instanceof Error ? error.message : "Organization password reset requests could not be loaded.");
    } finally {
      if (showLoading) setIsLoadingResetRequests(false);
    }
  }, []);

  useEffect(() => {
    void loadResetRequests(true);
    const interval = window.setInterval(() => void loadResetRequests(false), 30000);
    return () => window.clearInterval(interval);
  }, [loadResetRequests]);

  async function reviewResetRequest(requestId: string, decision: "APPROVED" | "REJECTED") {
    setProcessingResetId(requestId);
    setResetRequestError("");
    try {
      const accessToken = await getApiAccessToken();
      const response = await fetch(apiUrl("/api/admin/organization-password-resets"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ requestId, decision }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The password reset request could not be reviewed.");
      await loadResetRequests(false);
    } catch (error) {
      setResetRequestError(error instanceof Error ? error.message : "The password reset request could not be reviewed.");
    } finally {
      setProcessingResetId("");
    }
  }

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

          <SimulatedFleetPanel communities={simulationCommunities} error={simulationError} />

          <section className="panel network-password-resets">
            <div className="network-directory-toolbar">
              <div>
                <h3>{t("Organization password reset requests")}</h3>
                <p>{t("Approve requests before users receive a secure reset link.")}</p>
              </div>
              <button className="button-outline" disabled={isLoadingResetRequests} onClick={() => void loadResetRequests(true)} type="button">
                <RefreshCw className={isLoadingResetRequests ? "spin" : ""} size={14} /> {t("Refresh")}
              </button>
            </div>
            {resetRequestError && <p className="dashboard-error network-reset-error" role="alert">{t(resetRequestError)}</p>}
            <div className="network-reset-list">
              {isLoadingResetRequests && !resetRequests.length ? (
                <p className="network-reset-empty">{t("Loading reset requests…")}</p>
              ) : resetRequests.length ? resetRequests.map((resetRequest) => (
                <article className="network-reset-row" key={resetRequest.id}>
                  <div className="network-reset-person">
                    <strong>{resetRequest.full_name || t("Organization account")}</strong>
                    <span>{resetRequest.email}</span>
                    <small>{t("Requested at")} · {new Date(resetRequest.requested_at).toLocaleString(language === "bn" ? "bn-BD" : "en-US")}</small>
                  </div>
                  <div className="network-reset-actions">
                    <button
                      className="button-outline network-reset-reject"
                      disabled={processingResetId !== ""}
                      onClick={() => void reviewResetRequest(resetRequest.id, "REJECTED")}
                      type="button"
                    >
                      <X size={14} /> {t("Reject")}
                    </button>
                    <button
                      className="button-outline network-reset-approve"
                      disabled={processingResetId !== ""}
                      onClick={() => void reviewResetRequest(resetRequest.id, "APPROVED")}
                      type="button"
                    >
                      <Check size={14} /> {t("Approve reset")}
                    </button>
                  </div>
                </article>
              )) : (
                <p className="network-reset-empty">{t("There are no pending Organization password reset requests.")}</p>
              )}
            </div>
            <p className="network-reset-note">{t("After approval, the user checks here for approval and receives a Supabase recovery link to set their new password.")}</p>
          </section>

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
