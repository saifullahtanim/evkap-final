"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, CarFront, Eye, EyeOff, KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import type { AccountRole } from "@/lib/account";
import { getSupabaseBrowserClient, isSupabaseBrowserConfigured } from "@/lib/supabase-browser";
import { AuthHeader } from "@/components/auth-header";
import { useAuthLocale } from "@/components/auth-locale";
import { useBrandTransition } from "@/components/brand-transition";
import { ProjectLogo } from "@/components/project-logo";
import { SocialAuthButtons } from "@/components/social-auth-buttons";
import { apiUrl } from "@/lib/api-client";

const roleLabels: Record<AccountRole, string> = {
  PASSENGER: "Passenger",
  DRIVER: "Driver",
  COMMUNITY_ADMIN: "Community Admin",
  SUPER_ADMIN: "Super Admin",
};

const accountRoles = [
  { role: "PASSENGER", title: "Passenger", Icon: UserRound },
  { role: "DRIVER", title: "Driver", Icon: CarFront },
  { role: "COMMUNITY_ADMIN", title: "Community Admin", Icon: Building2 },
  { role: "SUPER_ADMIN", title: "Super Admin", Icon: ShieldCheck },
] satisfies { role: AccountRole; title: string; Icon: typeof UserRound }[];

export function AuthForm({ role: fixedRole }: { role?: AccountRole }) {
  const { t } = useAuthLocale();
  const { showTransition } = useBrandTransition();
  const router = useRouter();
  const configured = isSupabaseBrowserConfigured();
  const [selectedRole, setSelectedRole] = useState<AccountRole | null>(fixedRole ?? null);
  const role = fixedRole ?? selectedRole;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [superAdminCode, setSuperAdminCode] = useState(["", "", "", "", "", ""]);
  const superAdminCodeValue = superAdminCode.join("");
  const [superAdminCodeStatus, setSuperAdminCodeStatus] = useState<"idle" | "checking" | "valid" | "invalid" | "error">("idle");
  const [verifiedSuperAdminCode, setVerifiedSuperAdminCode] = useState("");
  const otpInputs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (role !== "SUPER_ADMIN" || isResettingPassword || superAdminCodeValue.length !== 6) {
      setSuperAdminCodeStatus("idle");
      return;
    }

    const controller = new AbortController();
    setSuperAdminCodeStatus("checking");
    const timer = window.setTimeout(() => {
      void fetch(apiUrl("/api/auth/verify-super-admin-code"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: superAdminCodeValue }),
        signal: controller.signal,
      }).then((response) => {
        if (!controller.signal.aborted) {
          if (response.ok) setVerifiedSuperAdminCode(superAdminCodeValue);
          setSuperAdminCodeStatus(response.ok ? "valid" : response.status === 403 ? "invalid" : "error");
        }
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error("Could not verify the Super Admin setup code.", error);
          setSuperAdminCodeStatus("error");
        }
      });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isResettingPassword, role, superAdminCodeValue]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("social") === "failed") {
      setFeedback(t("Social sign-in could not be completed. Check your provider setup and try again."));
    } else if (params.get("reset") === "failed") {
      setFeedback(t("That password reset link is invalid or expired. Request another one."));
    }
  }, [t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");

    if (!configured) {
      setFeedback(t("Sign-in is not configured. Add the Supabase URL and public key to .env.local."));
      return;
    }

    if (!isResettingPassword && !role) {
      setFeedback(t("Choose your account type to continue."));
      return;
    }
    if (!isResettingPassword && role === "SUPER_ADMIN" && superAdminCodeValue.length !== 6) {
      setFeedback(t("Enter the 6-digit Super Admin setup code."));
      return;
    }
    if (!isResettingPassword && role === "SUPER_ADMIN" && (superAdminCodeStatus !== "valid" || verifiedSuperAdminCode !== superAdminCodeValue)) {
      setFeedback(t(superAdminCodeStatus === "invalid" ? "The Super Admin setup code is invalid." : "Verify the setup code before signing in."));
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (isResettingPassword) {
        const callbackUrl = new URL("/auth/callback", window.location.origin);
        callbackUrl.searchParams.set("flow", "recovery");
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: callbackUrl.toString(),
        });
        if (error) {
          setFeedback(t("A password reset email could not be sent. Check the email address and try again."));
          return;
        }
        setResetSent(true);
        setFeedback(t("If an account exists for that email, a password reset email has been sent."));
        return;
      }

      if (role === "SUPER_ADMIN") {
        const codeResponse = await fetch(apiUrl("/api/auth/verify-super-admin-code"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: superAdminCodeValue }),
        });
        if (!codeResponse.ok) {
          setFeedback(t("The Super Admin setup code is invalid."));
          return;
        }
      }

      if (!role) {
        setFeedback(t("Choose your account type to continue."));
        return;
      }

      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError || !signInData.user) {
        setFeedback(t("Those sign-in details were not accepted. Check them and try again."));
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", signInData.user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (profileError || !profile || profile.role !== role) {
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
          setFeedback(t("This account cannot use this sign-in page, and the session could not be cleared. Close this tab and try again."));
          return;
        }
        setFeedback(
          profileError || !profile
            ? t("This account does not have an active EVkap profile. Contact your administrator.")
            : t(`This account is not assigned to the ${roleLabels[role]} workspace.`),
        );
        return;
      }

      const transition = showTransition(300);
      router.replace("/");
      await transition;
    } catch (error) {
      setFeedback(error instanceof Error && t(error.message) !== error.message
        ? t(error.message)
        : t("Something went wrong. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <AuthHeader />

      <div className="auth-layout">
        <section className="auth-card">
          <div className="auth-kicker"><span /> {t(!isResettingPassword && role ? `${roleLabels[role].toUpperCase()} WORKSPACE` : "EVKAP ACCOUNT")}</div>
          <h1>{t(isResettingPassword ? "Reset your password" : role ? `${roleLabels[role]} sign in` : "Log in to your EVkap account")}</h1>
          <p className="auth-intro">{t(isResettingPassword
            ? "Enter the email address linked to your EVkap account and we will send a reset link."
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
            <div className={resetSent ? "auth-feedback auth-feedback-success" : "auth-feedback auth-feedback-error"} role={resetSent ? "status" : "alert"}>
              {feedback}
            </div>
          )}

          {!fixedRole && !isResettingPassword && (
            <fieldset className="auth-role-field">
              <legend>{t("Choose your account type")}</legend>
              <div aria-label={t("Choose your account type")} className="auth-role-options" role="group">
                {accountRoles.map(({ role: accountRole, title, Icon }) => (
                  <button
                    aria-pressed={selectedRole === accountRole}
                    className={selectedRole === accountRole ? "auth-role-option is-selected" : "auth-role-option"}
                    key={accountRole}
                    onClick={() => { setSelectedRole(accountRole); setFeedback(""); }}
                    type="button"
                  >
                    <Icon size={18} />
                    <span>{t(title)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {role && !isResettingPassword && role === "SUPER_ADMIN" && (
            <section
              className={`super-admin-login-code${superAdminCodeStatus === "valid" && verifiedSuperAdminCode === superAdminCodeValue ? " is-valid" : ""}${superAdminCodeStatus === "invalid" || superAdminCodeStatus === "error" ? " is-invalid" : ""}`}
              aria-label={t("Super Admin setup code")}
            >
              <div className="super-admin-login-code-heading">
                <span>{t("Enter setup code")}</span>
                <small>{t("6-digit verification code")}</small>
              </div>
              <div className="super-admin-otp" role="group" aria-label={t("6-digit Super Admin setup code")}>
                {Array.from({ length: 6 }, (_, index) => (
                  <input
                    aria-label={t("Digit")}
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    className="super-admin-otp-input"
                    inputMode="numeric"
                    key={index}
                    maxLength={1}
                    onChange={(event) => {
                      const digit = event.target.value.replace(/\D/g, "").slice(-1);
                      setSuperAdminCode((current) => current.map((value, digitIndex) => digitIndex === index ? digit : value));
                      if (digit && index < 5) otpInputs.current[index + 1]?.focus();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Backspace" && index > 0 && !superAdminCode[index]) {
                        otpInputs.current[index - 1]?.focus();
                      }
                    }}
                    onPaste={(event) => {
                      event.preventDefault();
                      const digits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                      setSuperAdminCode(Array.from({ length: 6 }, (_, digitIndex) => digits[digitIndex] ?? ""));
                      otpInputs.current[Math.min(digits.length, 5)]?.focus();
                    }}
                    ref={(element) => { otpInputs.current[index] = element; }}
                    type="text"
                    value={superAdminCode[index] ?? ""}
                  />
                ))}
              </div>
              <p className={`super-admin-code-status is-${superAdminCodeStatus === "valid" && verifiedSuperAdminCode !== superAdminCodeValue ? "checking" : superAdminCodeStatus}`} aria-live="polite">
                {t(superAdminCodeStatus === "valid" && verifiedSuperAdminCode !== superAdminCodeValue ? "Checking setup code…" : superAdminCodeStatus === "checking"
                  ? "Checking setup code…"
                  : superAdminCodeStatus === "valid"
                    ? "Setup code verified"
                    : superAdminCodeStatus === "invalid"
                      ? "Incorrect setup code"
                      : superAdminCodeStatus === "error"
                        ? "Could not verify the code. Check your connection and try again."
                        : "Enter the 6-digit Super Admin setup code.")}
              </p>
            </section>
          )}

          {role && !isResettingPassword && (
            <SocialAuthButtons
              flow="login"
              onError={setFeedback}
              role={role}
              superAdminCode={superAdminCodeValue}
            />
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>{t("Email address")}</span>
              <span className="auth-input-wrap">
                <Mail size={17} />
                <input
                  autoComplete="email"
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (resetSent) {
                      setResetSent(false);
                      setFeedback("");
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
                <input autoComplete="current-password" onChange={(event) => setPassword(event.target.value)} placeholder={t("Enter your password")} required type={showPassword ? "text" : "password"} value={password} />
                <button className="auth-password-toggle" type="button" aria-label={t(showPassword ? "Hide password" : "Show password")} onClick={() => setShowPassword((value) => !value)}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>}

            {!isResettingPassword && (
              <button
                className="auth-forgot-link"
                onClick={() => { setIsResettingPassword(true); setResetSent(false); setFeedback(""); }}
                type="button"
              >
                {t("Forgot password?")}
              </button>
            )}

            <button className="auth-submit" disabled={!configured || isSubmitting || (!isResettingPassword && !role)} type="submit">
              {isSubmitting
                ? t(isResettingPassword ? "Sending reset link…" : "Signing in…")
                : t(isResettingPassword ? "Send reset link" : role ? `Sign in as ${roleLabels[role]}` : "Sign in")}
              {!isSubmitting && <ArrowRight size={17} />}
            </button>
          </form>

          {isResettingPassword && (
            <div className="auth-switch">
              <button className="auth-text-button" onClick={() => { setIsResettingPassword(false); setResetSent(false); setFeedback(""); }} type="button">
                {t("Back to sign in")}
              </button>
            </div>
          )}

          {!isResettingPassword && <div className="auth-switch">
            {fixedRole && <Link href="/login">{t("Choose a different account type")}</Link>}
            <span>{t("Don't have an account?")} <Link href="/register">{t("Sign up")}</Link></span>
          </div>}
          {!isResettingPassword && <p className="auth-security-note">{t("Access is based on the role assigned to your account.")}</p>}
        </section>
      </div>
      <footer className="auth-footer"><Link aria-label="EVkap home" className="auth-footer-home" href="/"><ProjectLogo className="brand-logo-auth-footer" /></Link><span>{t("Local rides, built around your community.")}</span></footer>
    </main>
  );
}
