"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Building2, CarFront, UserRound, X } from "lucide-react";
import { useAuthLocale } from "@/components/auth-locale";
import { startSocialAuth, type SocialProvider } from "@/lib/social-auth";
import { isSupabaseBrowserConfigured } from "@/lib/supabase-browser";
import type { AccountRole } from "@/lib/account";
import { ProjectLogo } from "@/components/project-logo";
import { isMainSiteHostname } from "@/lib/public-subdomains";
import { workspaceForRole, workspaceHostnameForRole } from "@/lib/workspace-domains";

const accountTypes = [
  { role: "PASSENGER", title: "Passenger", Icon: UserRound },
  { role: "DRIVER", title: "Driver", Icon: CarFront },
  { role: "COMMUNITY_ADMIN", title: "Community Admin", Icon: Building2 },
] satisfies { role: AccountRole; title: string; Icon: typeof UserRound }[];

type AuthEntryModalProps = { onClose: () => void };

export function AuthEntryModal({ onClose }: AuthEntryModalProps) {
  const { t } = useAuthLocale();
  const configured = isSupabaseBrowserConfigured();
  const [provider, setProvider] = useState<SocialProvider | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function continueWithProvider(role: AccountRole) {
    if (!provider) return;
    setIsConnecting(true);
    setErrorMessage("");
    if (isMainSiteHostname(window.location.hostname)) {
      const workspace = workspaceForRole(role);
      const loginUrl = new URL(workspace.loginPath, `https://${workspaceHostnameForRole(role)}`);
      loginUrl.searchParams.set("socialProvider", provider);
      window.location.assign(loginUrl.toString());
      return;
    }

    try {
      const { error } = await startSocialAuth(provider, role, "login", window.location.origin);
      if (error) {
        setErrorMessage(t("Social sign-in could not be started. Check provider setup and try again."));
        setIsConnecting(false);
      }
    } catch {
      setErrorMessage(t("Social sign-in could not be started. Check provider setup and try again."));
      setIsConnecting(false);
    }
  }

  return (
    <div
      className="auth-entry-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section aria-labelledby="auth-entry-title" aria-modal="true" className="auth-entry-modal" role="dialog">
        <button aria-label={t("Close")} className="auth-entry-close" onClick={onClose} type="button"><X size={21} /></button>
        <Link aria-label="EVkap home" className="auth-entry-brand" href="/" onClick={onClose}>
          <ProjectLogo className="brand-logo-auth-entry" priority />
        </Link>
        <h2 className="auth-entry-title" id="auth-entry-title">{t("Move around your community")}</h2>
        <p className="auth-entry-subtitle">{t("Sign in or create an EVkap account to get started.")}</p>

        {provider ? (
          <div className="auth-entry-role-step">
            <button className="auth-entry-back" onClick={() => { setProvider(null); setErrorMessage(""); }} type="button">
              <ArrowLeft size={15} /> {t("Back to sign-in options")}
            </button>
            <strong>{t("Choose your account type")}</strong>
            <div className="auth-entry-role-list">
              {accountTypes.map(({ role, title, Icon }) => (
                <button className="auth-entry-role-option" disabled={isConnecting} key={role} onClick={() => void continueWithProvider(role)} type="button">
                  <span className="auth-entry-role-icon"><Icon size={18} /></span>
                  <span><strong>{t(title)}</strong></span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="social-auth-buttons">
              <button className="social-auth-button" disabled={!configured} onClick={() => setProvider("google")} type="button">
                <svg aria-hidden="true" className="auth-entry-google-mark" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M21.6 12.23c0-.72-.06-1.42-.18-2.09H12v3.96h5.38a4.6 4.6 0 0 1-2 3.02v2.47h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z" />
                  <path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.41l-3.24-2.47c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.58-4.12H3.08v2.55A10 10 0 0 0 12 22Z" />
                  <path fill="#FBBC05" d="M6.42 13.96a6.01 6.01 0 0 1 0-3.92V7.49H3.08a10 10 0 0 0 0 9.02l3.34-2.55Z" />
                  <path fill="#EA4335" d="M12 5.92c1.47 0 2.79.5 3.83 1.52l2.87-2.87A9.58 9.58 0 0 0 12 2a10 10 0 0 0-8.92 5.49l3.34 2.55C7.2 7.68 9.4 5.92 12 5.92Z" />
                </svg>
                {t("Continue with Google")}
              </button>
              <button className="social-auth-button" disabled={!configured} onClick={() => setProvider("facebook")} type="button">
                <span aria-hidden="true" className="auth-entry-facebook-mark">f</span>{t("Continue with Facebook")}
              </button>
            </div>
            <div className="social-auth-divider"><span>{t("Or")}</span></div>
            <p className="auth-entry-email-links">
              <Link href="/register" onClick={onClose}>{t("Sign up")}</Link>
              <span>{t("or")}</span>
              <Link href="/login" onClick={onClose}>{t("Log in")}</Link>
              <span>{t("with email")}</span>
            </p>
            <p className="auth-entry-legal-note">{t("Secure sign-in for your EVkap account.")}</p>
          </>
        )}

        {errorMessage && <p className="auth-entry-error" role="alert">{errorMessage}</p>}
        {isConnecting && <p className="auth-entry-status" role="status">{t("Connecting…")}</p>}
      </section>
    </div>
  );
}
