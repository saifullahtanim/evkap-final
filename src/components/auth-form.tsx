"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Building2, CarFront, CheckCircle2, Eye, EyeOff, KeyRound, Mail, UserRound } from "lucide-react";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import type { AccountRole } from "@/lib/account";
import { AuthCaptcha } from "@/components/auth-captcha";
import { getSupabaseBrowserClient, isSupabaseBrowserConfigured } from "@/lib/supabase-browser";
import { AuthHeader } from "@/components/auth-header";
import { useAuthLocale } from "@/components/auth-locale";
import { authPortalHref, mainSiteHref, workspaceDashboardHref } from "@/lib/auth-routing";
import { isMainSiteHostname } from "@/lib/public-subdomains";
import { startSocialAuth, type SocialProvider } from "@/lib/social-auth";
import { workspaceHostnameForRole } from "@/lib/workspace-domains";
import { useBrandTransition } from "@/components/brand-transition";
import { ProjectLogo } from "@/components/project-logo";
import { OrganizationPasskeyInput, useOrganizationPasskeyValidation } from "@/components/organization-passkey-input";
import { SocialAuthButtons } from "@/components/social-auth-buttons";
import { apiUrl } from "@/lib/api-client";

const roleLabels: Record<AccountRole, string> = {
  PASSENGER: "Passenger",
  DRIVER: "Driver",
  COMMUNITY_ADMIN: "Community Admin",
  SUPER_ADMIN: "Organization",
};

function accountRoleFor(value: unknown): AccountRole | null {
  if (value === "PASSENGER") return "PASSENGER";
  if (value === "DRIVER") return "DRIVER";
  if (value === "COMMUNITY_ADMIN") return "COMMUNITY_ADMIN";
  if (value === "SUPER_ADMIN") return "SUPER_ADMIN";
  return null;
}

const accountLoginPaths: Record<AccountRole, string> = {
  PASSENGER: "/login/passenger",
  DRIVER: "/login/driver",
  COMMUNITY_ADMIN: "/login/cadmin",
  SUPER_ADMIN: "/login/organization",
};

const accountRoles = [
  { role: "PASSENGER", title: "Passenger", Icon: UserRound },
  { role: "DRIVER", title: "Driver", Icon: CarFront },
  { role: "COMMUNITY_ADMIN", title: "Community Admin", Icon: Building2 },
] satisfies { role: AccountRole; title: string; Icon: typeof UserRound }[];

export function AuthForm({ role: fixedRole }: { role?: AccountRole }) {
  const { t } = useAuthLocale();
  const { showWorkspaceLoading, hideWorkspaceLoading } = useBrandTransition();
  const router = useRouter();
  const configured = isSupabaseBrowserConfigured();
  const [selectedRole, setSelectedRole] = useState<AccountRole | null>(fixedRole ?? null);
  const role = fixedRole ?? selectedRole;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationPasskey, setOrganizationPasskey] = useState("");
  const [organizationPasskeyInvalid, setOrganizationPasskeyInvalid] = useState(false);
  const organizationPasskeyValidation = useOrganizationPasskeyValidation(organizationPasskey);
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaFeedback, setCaptchaFeedback] = useState("");
  const captchaSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
  const captchaRef = useRef<TurnstileInstance>(null);
  const socialLoginStarted = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackIsSuccess, setFeedbackIsSuccess] = useState(false);
  const [workspaceMismatchRole, setWorkspaceMismatchRole] = useState<AccountRole | null>(null);
  const [organizationResetRequested, setOrganizationResetRequested] = useState(false);

  function resetCaptcha() {
    setCaptchaToken("");
    setCaptchaFeedback("");
    captchaRef.current?.reset();
  }

  function resetSignInInputs() {
    setEmail("");
    setPassword("");
    setOrganizationPasskey("");
    setOrganizationPasskeyInvalid(false);
    setWorkspaceMismatchRole(null);
    setShowPassword(false);
    resetCaptcha();
  }

  function selectAccountRole(accountRole: AccountRole) {
    const loginPath = accountLoginPaths[accountRole];
    if (isMainSiteHostname(window.location.hostname)) {
      window.location.assign(authPortalHref(loginPath));
      return;
    }

    setSelectedRole(accountRole);
    setFeedback("");
    setWorkspaceMismatchRole(null);
    router.push(loginPath);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("workspace") === "mismatch") {
      setFeedback(t("This signed-in account is not assigned to this subdomain. Sign in with an account for the selected workspace."));
    } else if (params.get("workspace") === "unavailable") {
      setFeedback(t("We could not verify this account's workspace. Please try again in a moment."));
    } else if (params.get("social") === "failed") {
      setFeedback(t("Social sign-in could not be completed. Check your provider setup and try again."));
    } else if (params.get("reset") === "failed") {
      setFeedback(t("That password reset link is invalid or expired. Request another one."));
    }
  }, [t]);

  useEffect(() => {
    const requestedRole = accountRoleFor(new URLSearchParams(window.location.search).get("role"));
    if (requestedRole && (!fixedRole || requestedRole === fixedRole)) setSelectedRole(requestedRole);
  }, [fixedRole]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const providerParameter = params.get("socialProvider");
    if (!providerParameter || socialLoginStarted.current) return;

    const provider: SocialProvider | null = providerParameter === "google" || providerParameter === "facebook"
      ? providerParameter
      : null;
    const requestedRole = accountRoleFor(params.get("role")) ?? role;
    const socialRole = fixedRole ?? requestedRole;
    if (!socialRole || socialRole === "SUPER_ADMIN" || !provider) {
      setFeedback(t("Social sign-in could not be completed. Check your provider setup and try again."));
      return;
    }

    socialLoginStarted.current = true;
    void (async () => {
      try {
        const result = await startSocialAuth(provider, socialRole, "login", window.location.origin);
        if (result.error) {
          setFeedback(t("Social sign-in could not be started. Check your provider setup and try again."));
        }
      } catch {
        setFeedback(t("Social sign-in could not be started. Check your provider setup and try again."));
      }
    })();
  }, [fixedRole, role, t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    setFeedbackIsSuccess(false);

    if (!configured) {
      setFeedback(t("Sign-in is not configured. Add the Supabase URL and public key to .env.local."));
      return;
    }

    if (!isResettingPassword && !role) {
      setFeedback(t("Choose your account type to continue."));
      return;
    }
    if (role === "SUPER_ADMIN" && organizationPasskey.replace(/\D/g, "").length !== 6) {
      setFeedback(t("Enter all 6 digits to continue."));
      return;
    }
    if (role === "SUPER_ADMIN" && (organizationPasskeyInvalid || organizationPasskeyValidation.status !== "valid")) {
      setFeedback(organizationPasskeyValidation.message ?? t(
        organizationPasskeyInvalid || organizationPasskeyValidation.status === "invalid"
          ? "Incorrect setup code"
          : "Verify the organization setup code to continue.",
      ));
      return;
    }
    if (!captchaSiteKey) {
      setFeedback(t("CAPTCHA is not configured. Set NEXT_PUBLIC_TURNSTILE_SITE_KEY in your hosting environment and redeploy."));
      return;
    }
    if (!captchaToken) {
      setFeedback(t("Complete the CAPTCHA to continue."));
      return;
    }

    setIsSubmitting(true);
    let organizationSessionNeedsCleanup = false;
    let redirectingToDashboard = false;
    try {
      if (!isResettingPassword) showWorkspaceLoading();
      const supabase = getSupabaseBrowserClient();
      if (isResettingPassword) {
        if (role === "SUPER_ADMIN") {
          const action = organizationResetRequested ? "STATUS" : "REQUEST";
          const requestResponse = await fetch(apiUrl("/api/auth/organization-password-reset"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action,
              email: email.trim().toLowerCase(),
              captchaToken,
              organizationPasskey: organizationPasskey.replace(/\D/g, ""),
            }),
          });
          const requestResult = await requestResponse.json() as { error?: string; requestReceived?: boolean; status?: string };
          if (!requestResponse.ok) {
            if (requestResponse.status === 403 && requestResult.error === "The organization passkey was not accepted.") {
              setOrganizationPasskeyInvalid(true);
            } else {
              setFeedback(t(requestResult.error ?? "The password reset request could not be completed."));
            }
            return;
          }
          if (action === "REQUEST") {
            setOrganizationResetRequested(true);
            setFeedback(t("Your request was sent. After approval, complete CAPTCHA and check approval here to receive a secure reset link."));
            setFeedbackIsSuccess(true);
            return;
          }
          if (requestResult.status === "REJECTED") {
            setOrganizationResetRequested(false);
            setFeedback(t("Your password reset request was declined. Contact an Organization admin."));
            return;
          }
          if (requestResult.status !== "APPROVED") {
            setFeedback(t("Your request is waiting for Organization admin approval."));
            setFeedbackIsSuccess(true);
            return;
          }
        }

        const callbackUrl = new URL(authPortalHref("/auth/callback"), window.location.origin);
        callbackUrl.searchParams.set("flow", "recovery");
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: callbackUrl.toString(),
          captchaToken,
        });
        if (error) {
          setFeedback(t("A password reset email could not be sent. Check the email address and try again."));
          return;
        }
        setResetSent(true);
        setFeedbackIsSuccess(true);
        setFeedback(t("If an account exists for that email, a password reset email has been sent."));
        return;
      }

      if (!role) {
        setFeedback(t("Choose your account type to continue."));
        return;
      }

      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
        options: { captchaToken },
      });
      if (signInError || !signInData.user) {
        setFeedback(t(signInError?.message.toLowerCase().includes("captcha")
          ? "CAPTCHA verification failed. Please try again."
          : "Email or password is incorrect. Check your details and try again."));
        resetSignInInputs();
        return;
      }
      organizationSessionNeedsCleanup = role === "SUPER_ADMIN";

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", signInData.user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (profileError || !profile || profile.role !== role) {
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
          resetSignInInputs();
          setFeedback(t("This account cannot use this sign-in page, and the session could not be cleared. Close this tab and try again."));
          return;
        }
        organizationSessionNeedsCleanup = false;
        const assignedRole = !profileError && profile ? accountRoleFor(profile.role) : null;
        resetSignInInputs();
        if (assignedRole) {
          setWorkspaceMismatchRole(assignedRole);
          if (!fixedRole && assignedRole !== "SUPER_ADMIN") setSelectedRole(assignedRole);
          const message = !fixedRole && assignedRole !== "SUPER_ADMIN"
            ? t("This account is assigned to the {workspace} workspace. We selected it. Enter your email and password again.")
            : t("This account is assigned to the {workspace} workspace. Use that workspace's sign-in page to continue.");
          setFeedback(message.replace("{workspace}", t(roleLabels[assignedRole])));
        } else {
          setFeedback(
            profileError || !profile
              ? t("This account does not have an active EVkap profile. Contact your administrator.")
              : t("This account belongs to a different workspace. Choose the workspace assigned to your account and try again."),
          );
        }
        return;
      }

      if (role === "SUPER_ADMIN") {
        const passkeyResponse = await fetch(apiUrl("/api/auth/verify-organization-passkey"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${signInData.session?.access_token ?? ""}`,
          },
          body: JSON.stringify({ organizationPasskey: organizationPasskey.trim() }),
        });
        const passkeyResult = await passkeyResponse.json() as { error?: string };
        if (!passkeyResponse.ok) {
          const { error: signOutError } = await supabase.auth.signOut();
          if (signOutError) {
            resetSignInInputs();
            setFeedback(t("The organization passkey was not accepted, and the session could not be cleared. Close this tab and try again."));
            return;
          }
          organizationSessionNeedsCleanup = false;
          resetSignInInputs();
          if (passkeyResponse.status === 403 && passkeyResult.error === "The organization passkey was not accepted.") {
            setFeedback(t("The organization passkey was not accepted."));
          } else {
            setFeedback(t(passkeyResult.error ?? "The organization passkey was not accepted."));
          }
          return;
        }
        setOrganizationPasskeyInvalid(false);
        organizationSessionNeedsCleanup = false;
      }

      window.sessionStorage.removeItem(`evkap-area-welcome-completed:${signInData.user.id}`);
      redirectingToDashboard = true;
      hideWorkspaceLoading();
      const dashboardUrl = workspaceDashboardHref(role, window.location.hostname);
      if (dashboardUrl === "/") router.replace(dashboardUrl);
      else window.location.replace(dashboardUrl);
    } catch (error) {
      if (organizationSessionNeedsCleanup) {
        try {
          const { error: signOutError } = await getSupabaseBrowserClient().auth.signOut();
          if (signOutError) {
            if (!isResettingPassword) resetSignInInputs();
            setFeedback(t("The organization sign-in could not be verified, and the session could not be cleared. Close this tab and try again."));
            return;
          }
        } catch {
          if (!isResettingPassword) resetSignInInputs();
          setFeedback(t("The organization sign-in could not be verified, and the session could not be cleared. Close this tab and try again."));
          return;
        }
      }
      if (!isResettingPassword) resetSignInInputs();
      setFeedback(error instanceof Error && t(error.message) !== error.message
        ? t(error.message)
        : t("Something went wrong. Please try again."));
    } finally {
      if (!redirectingToDashboard) hideWorkspaceLoading();
      setIsSubmitting(false);
      resetCaptcha();
    }
  }

  const feedbackHeading = workspaceMismatchRole
    ? !fixedRole && workspaceMismatchRole !== "SUPER_ADMIN" ? "Workspace selected" : "Wrong workspace"
    : feedbackIsSuccess ? "Request received" : "Sign-in failed";

  return (
    <main className="auth-page">
      <AuthHeader />

      <div className="auth-layout">
        <section className="auth-card">
          <div className="auth-kicker"><span /> {t(!isResettingPassword && role ? `${roleLabels[role].toUpperCase()} WORKSPACE` : "EVKAP ACCOUNT")}</div>
          <h1>{t(isResettingPassword ? "Reset your password" : role ? `${roleLabels[role]} sign in` : "Log in to your EVkap account")}</h1>
          <p className="auth-intro">{t(isResettingPassword
            ? role === "SUPER_ADMIN"
              ? "Enter your Organization email and setup code. An admin must approve the request before a secure reset link is sent."
              : "Enter the email address linked to your EVkap account and we will send a reset link."
            : role
            ? `Sign in with the account assigned to your ${roleLabels[role]} workspace.`
            : "Select your account type, then sign in to your EVkap workspace.")}</p>

          {!configured && (
            <div className="auth-feedback auth-feedback-error" role="alert">
              <strong>{t("Connect your Supabase project to enable sign-in.")}</strong>
              <span>{t("Add the Project URL and anon or publishable key to `evkap-app/.env.local`, then restart the dev server.")}</span>
              <a href="https://supabase.com/dashboard/" target="_blank" rel="noreferrer">{t("Open Supabase dashboard")} <ArrowRight size={13} /></a>
            </div>
          )}
          {feedback && (
            <div
              className={`auth-feedback auth-feedback-rich ${feedbackIsSuccess ? "auth-feedback-success" : "auth-feedback-error"}${workspaceMismatchRole ? " auth-feedback-workspace" : ""}`}
              role={feedbackIsSuccess ? "status" : "alert"}
            >
              <span aria-hidden="true" className="auth-feedback-symbol">
                {feedbackIsSuccess ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              </span>
              <div className="auth-feedback-copy">
                <strong>{t(feedbackHeading)}</strong>
                <span>{feedback}</span>
                {workspaceMismatchRole && (fixedRole || workspaceMismatchRole === "SUPER_ADMIN") && (
                  <a href={`https://${workspaceHostnameForRole(workspaceMismatchRole)}`}>
                    {t(workspaceMismatchRole === "SUPER_ADMIN" ? "Go to Organization sign in" : "Go to the correct workspace")}
                    <ArrowRight size={14} />
                  </a>
                )}
              </div>
            </div>
          )}

          {!fixedRole && !role && !isResettingPassword && (
            <fieldset className="auth-role-field">
              <legend>{t("Choose your account type")}</legend>
              <div aria-label={t("Choose your account type")} className="auth-role-options" role="group">
                {accountRoles.map(({ role: accountRole, title, Icon }) => (
                  <button
                    aria-pressed={selectedRole === accountRole}
                    className={selectedRole === accountRole ? "auth-role-option is-selected" : "auth-role-option"}
                    key={accountRole}
                    onClick={() => selectAccountRole(accountRole)}
                    type="button"
                  >
                    <Icon size={18} />
                    <span>{t(title)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {role && role !== "SUPER_ADMIN" && !isResettingPassword && (
            <SocialAuthButtons
              flow="login"
              onError={setFeedback}
              role={role}
            />
          )}

          {(role || isResettingPassword) && <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>{t("Email address")}</span>
              <span className="auth-input-wrap">
                <Mail size={17} />
                <input
                  autoComplete="email"
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setFeedback("");
                    setFeedbackIsSuccess(false);
                    setWorkspaceMismatchRole(null);
                    if (resetSent || organizationResetRequested) {
                      setResetSent(false);
                      setOrganizationResetRequested(false);
                      setFeedback("");
                      setFeedbackIsSuccess(false);
                    }
                  }}
                  placeholder="you@example.com"
                  required
                  type="email"
                  value={email}
                />
              </span>
            </label>

            {!isResettingPassword && <label className="auth-field">
              <span>{t("Password")}</span>
              <span className="auth-input-wrap">
                <KeyRound size={17} />
                <input autoComplete="current-password" onChange={(event) => {
                  setPassword(event.target.value);
                  setFeedback("");
                  setFeedbackIsSuccess(false);
                  setWorkspaceMismatchRole(null);
                }} placeholder={t("Enter your password")} required type={showPassword ? "text" : "password"} value={password} />
                <button className="auth-password-toggle" type="button" aria-label={t(showPassword ? "Hide password" : "Show password")} onClick={() => setShowPassword((value) => !value)}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>}

            {role === "SUPER_ADMIN" && (
              <OrganizationPasskeyInput
                invalid={organizationPasskeyInvalid}
                onChange={(value) => {
                  setOrganizationPasskey(value);
                  setOrganizationPasskeyInvalid(false);
                  setFeedback("");
                  setFeedbackIsSuccess(false);
                  setWorkspaceMismatchRole(null);
                }}
                status={organizationPasskeyValidation.status}
                statusMessage={organizationPasskeyValidation.message}
                value={organizationPasskey}
              />
            )}

            {(isResettingPassword || role) && (
              <AuthCaptcha
                ref={captchaRef}
                siteKey={captchaSiteKey}
                token={captchaToken}
                feedback={captchaFeedback}
                onTokenChange={setCaptchaToken}
                onFeedbackChange={setCaptchaFeedback}
              />
            )}

            {!isResettingPassword && (
              <button
                className="auth-forgot-link"
                onClick={() => {
                  resetCaptcha();
                  setIsResettingPassword(true);
                  setResetSent(false);
                  setOrganizationResetRequested(false);
                  setOrganizationPasskeyInvalid(false);
                  setFeedback("");
                  setFeedbackIsSuccess(false);
                }}
                type="button"
              >
                {t("Forgot password?")}
              </button>
            )}

            <button className="auth-submit" disabled={!configured || isSubmitting || (!isResettingPassword && !role) || (role === "SUPER_ADMIN" && (organizationPasskeyInvalid || organizationPasskeyValidation.status !== "valid")) || !captchaSiteKey || !captchaToken} type="submit">
              {isSubmitting
                ? t(isResettingPassword
                  ? role === "SUPER_ADMIN" && organizationResetRequested ? "Checking approval…" : role === "SUPER_ADMIN" ? "Sending approval request…" : "Sending reset link…"
                  : "Signing in…")
                : t(isResettingPassword
                  ? role === "SUPER_ADMIN" ? organizationResetRequested ? "Check approval and send reset link" : "Request admin approval" : "Send reset link"
                  : role ? `Sign in as ${roleLabels[role]}` : "Sign in")}
              {!isSubmitting && <ArrowRight size={17} />}
            </button>
          </form>}

          {isResettingPassword && (
            <div className="auth-switch">
              <button className="auth-text-button" onClick={() => {
                resetCaptcha();
                setIsResettingPassword(false);
                setResetSent(false);
                setOrganizationResetRequested(false);
                setFeedback("");
                setFeedbackIsSuccess(false);
              }} type="button">
                {t("Back to sign in")}
              </button>
            </div>
          )}

          {!isResettingPassword && (
            <div className="auth-switch">
              {role === "SUPER_ADMIN"
                ? <>
                    <span>{t("Need an organization account?")} <Link href={authPortalHref("/register/organization")}>{t("Sign up")}</Link></span>
                    <Link href={authPortalHref("/login")}>{t("Change account type")}</Link>
                  </>
                : role
                ? <>
                    <span>{t("Don't have an account?")} <Link href={authPortalHref(`/signup?role=${role}`)}>{t("Sign up")}</Link></span>
                    <Link href={authPortalHref("/login")}>{t("Change account type")}</Link>
                  </>
                : <span>{t("Don't have an account?")} <Link href={authPortalHref("/signup")}>{t("Sign up")}</Link></span>}
            </div>
          )}
          {!isResettingPassword && <p className="auth-security-note">{t("Access is based on the role assigned to your account.")}</p>}
        </section>
      </div>
      <footer className="auth-footer"><Link aria-label="EVkap home" className="auth-footer-home" href={mainSiteHref("/#home")}><ProjectLogo className="brand-logo-auth-footer" /></Link><span>{t("Local rides, built around your community.")}</span></footer>
    </main>
  );
}
