"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, CarFront, KeyRound, Mail, UserRound } from "lucide-react";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { AuthHeader } from "@/components/auth-header";
import { AuthCaptcha } from "@/components/auth-captcha";
import { useAuthLocale } from "@/components/auth-locale";
import { ProjectLogo } from "@/components/project-logo";
import { OrganizationPasskeyInput, useOrganizationPasskeyValidation } from "@/components/organization-passkey-input";
import { apiUrl } from "@/lib/api-client";
import { getSupabaseBrowserClient, isSupabaseBrowserConfigured } from "@/lib/supabase-browser";
import { isPasswordValid } from "@/lib/password-policy";
import type { AccountRole } from "@/lib/account";
import { SocialAuthButtons } from "@/components/social-auth-buttons";
import { isMainSiteHostname } from "@/lib/public-subdomains";
import { authPortalHref, mainSiteHref, workspaceDashboardHref } from "@/lib/auth-routing";

type RegistrationRole = AccountRole;
type PublicRegistrationRole = Exclude<RegistrationRole, "SUPER_ADMIN">;

const roleLabels: Record<RegistrationRole, string> = {
  PASSENGER: "Passenger",
  DRIVER: "Driver",
  COMMUNITY_ADMIN: "Community Admin",
  SUPER_ADMIN: "Organization",
};

const accountChoices = [
  { role: "PASSENGER", description: "Book and manage your rides", Icon: UserRound },
  { role: "DRIVER", description: "Manage shifts and ride requests", Icon: CarFront },
  { role: "COMMUNITY_ADMIN", description: "Manage a community fleet", Icon: Building2 },
] satisfies { role: PublicRegistrationRole; description: string; Icon: typeof UserRound }[];

function isRegistrationRole(value: string | null): value is RegistrationRole {
  return value === "PASSENGER"
    || value === "DRIVER"
    || value === "COMMUNITY_ADMIN"
    || value === "SUPER_ADMIN";
}

type ApiResponse = {
  error?: string;
  approvalRequired?: boolean;
};

type RegistrationProfile = {
  email: string;
  fullName: string;
  requestedRole: RegistrationRole;
  organizationPasskey?: string;
};

export function RegistrationForm({ role: fixedRole }: { role?: AccountRole }) {
  const { t } = useAuthLocale();
  const router = useRouter();
  const configured = isSupabaseBrowserConfigured();
  const [selectedRole, setSelectedRole] = useState<RegistrationRole | null>(fixedRole ?? null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [organizationPasskey, setOrganizationPasskey] = useState("");
  const [organizationPasskeyInvalid, setOrganizationPasskeyInvalid] = useState(false);
  const organizationPasskeyValidation = useOrganizationPasskeyValidation(organizationPasskey);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaFeedback, setCaptchaFeedback] = useState("");
  const [existingAccountSignIn, setExistingAccountSignIn] = useState(false);
  const captchaSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
  const captchaRef = useRef<TurnstileInstance>(null);
  const [step, setStep] = useState<"details" | "verification" | "complete">("details");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [socialRegistration, setSocialRegistration] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState("");
  const [showResendCaptcha, setShowResendCaptcha] = useState(false);
  const socialRegistrationStarted = useRef(false);

  function selectRegistrationRole(accountRole: RegistrationRole) {
    if (!fixedRole && isMainSiteHostname(window.location.hostname)) {
      const signupUrl = new URL(authPortalHref("/signup"), window.location.origin);
      signupUrl.searchParams.set("role", accountRole);
      window.location.assign(signupUrl.toString());
      return;
    }

    setSelectedRole(accountRole);
  }

  useEffect(() => {
    if (fixedRole) return;
    const roleParameter = new URLSearchParams(window.location.search).get("role");
    if (isRegistrationRole(roleParameter)) setSelectedRole(roleParameter);
  }, [fixedRole]);

  function resetCaptcha() {
    setCaptchaToken("");
    setCaptchaFeedback("");
    captchaRef.current?.reset();
  }

  const submitProfile = useCallback(async (accessToken: string, registration: RegistrationProfile) => {
    const response = await fetch(apiUrl("/api/auth/register-profile"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        email: registration.email,
        fullName: registration.fullName,
        requestedRole: registration.requestedRole,
        organizationPasskey: registration.organizationPasskey,
      }),
    });
    const result = await response.json() as ApiResponse;
    if (!response.ok) {
      if (registration.requestedRole === "SUPER_ADMIN" && response.status === 403 && result.error === "The organization passkey was not accepted.") {
        setOrganizationPasskeyInvalid(true);
        setFeedback("");
        return;
      }
      setFeedback(t(result.error ?? "Your account could not be created. Please try again."));
      return;
    }

    setOrganizationPasskeyInvalid(false);
    if (result.approvalRequired) {
      const { error: signOutError } = await getSupabaseBrowserClient().auth.signOut();
      if (signOutError) {
        setFeedback(t("Your application was submitted, but sign out failed. Please sign out before continuing."));
        return;
      }
      setApprovalRequired(true);
      setStep("complete");
      setFeedback(t("Your role request is waiting for administrator approval."));
      return;
    }

    setStep("complete");
    setFeedback(t("Your account has been created."));
    const dashboardUrl = workspaceDashboardHref(registration.requestedRole, window.location.hostname);
    if (dashboardUrl === "/") {
      router.replace(dashboardUrl);
      router.refresh();
    } else {
      window.location.replace(dashboardUrl);
    }
  }, [router, t]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("social") !== "register" || socialRegistrationStarted.current) return;
    const requestedRole = params.get("role");
    if (!requestedRole || !accountChoices.some((choice) => choice.role === requestedRole)) {
      setFeedback(t("Choose an account type to continue."));
      return;
    }
    if (fixedRole && requestedRole !== fixedRole) {
      setFeedback(t("This registration request does not match this workspace."));
      return;
    }

    socialRegistrationStarted.current = true;
    const role = requestedRole as RegistrationRole;
    setSelectedRole(role);
    void (async () => {
      try {
        const { data, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error || !data.session) {
          setFeedback(t("Social sign-in could not be completed. Check your provider setup and try again."));
          return;
        }
        const user = data.session.user;
        const registration = {
          email: user.email?.trim().toLowerCase() ?? "",
          fullName: String(user.user_metadata.full_name ?? user.user_metadata.name ?? "").trim(),
          requestedRole: role,
        };
        setFullName(registration.fullName);
        setEmail(registration.email);
        setSocialRegistration(true);

        if (registration.email && registration.fullName.length >= 2) {
          setIsSubmitting(true);
          try {
            await submitProfile(data.session.access_token, registration);
          } finally {
            setIsSubmitting(false);
          }
        }
      } catch {
        setFeedback(t("Social sign-in could not be completed. Check your provider setup and try again."));
      }
    })();
  }, [fixedRole, submitProfile, t]);

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    if (!selectedRole) return;
    if (fullName.trim().length < 2 || !email.trim()) {
      setFeedback(t("Enter a valid full name and email address."));
      return;
    }
    if (!socialRegistration && !isPasswordValid(password)) {
      setFeedback(t("Choose a password with at least 6 characters."));
      return;
    }
    if (selectedRole === "SUPER_ADMIN" && (organizationPasskeyInvalid || organizationPasskeyValidation.status !== "valid")) {
      setFeedback(organizationPasskeyValidation.message ?? t(
        organizationPasskeyInvalid || organizationPasskeyValidation.status === "invalid"
          ? "Incorrect setup code"
          : "Verify the organization setup code to continue.",
      ));
      return;
    }
    if (!socialRegistration && password !== confirmPassword) {
      setFeedback(t("Passwords do not match."));
      return;
    }
    if (!socialRegistration && !captchaSiteKey) {
      setFeedback(t("CAPTCHA is not configured. Set NEXT_PUBLIC_TURNSTILE_SITE_KEY in your hosting environment and redeploy."));
      return;
    }
    if (!socialRegistration && !captchaToken) {
      setFeedback(t("Complete the CAPTCHA to continue."));
      return;
    }
    setIsSubmitting(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        setFeedback(t("Your account could not be created. Please try again."));
        return;
      }

      let session = sessionData.session;
      if (socialRegistration && (!session || session.user.email?.toLowerCase() !== email.trim().toLowerCase())) {
        setFeedback(t("The signed-in account does not match this registration."));
        return;
      }

      if (session && session.user.email?.toLowerCase() !== email.trim().toLowerCase()) {
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) {
          setFeedback(t("The current session could not be signed out. Please try again."));
          return;
        }
        session = null;
      }

      if (!session) {
        if (existingAccountSignIn) {
          const { data: existingAccountData, error: existingAccountError } = await supabase.auth.signInWithPassword({
            email: email.trim().toLowerCase(),
            password,
            options: { captchaToken },
          });
          if (existingAccountError || !existingAccountData.session) {
            setFeedback(t("This email already has an account. Enter its existing password to continue with the selected role."));
            return;
          }
          session = existingAccountData.session;
          setExistingAccountSignIn(false);
        } else {
          const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
            email: email.trim().toLowerCase(),
            password,
            options: {
              captchaToken,
              data: { full_name: fullName.trim(), requested_role: selectedRole },
            },
          });
          if (signUpError) {
            const accountAlreadyExists = signUpError.code === "user_already_exists"
              || /already (registered|exists)/i.test(signUpError.message);
            if (accountAlreadyExists) {
              setExistingAccountSignIn(true);
              setFeedback(t("That email already has an account. Complete the CAPTCHA and submit again to continue."));
              return;
            }

            setFeedback(t(signUpError.message.toLowerCase().includes("captcha")
              ? "CAPTCHA verification failed. Please try again."
              : "Your account could not be created. Please try again."));
            return;
          } else {
            session = signUpData.session;
            if (!session) {
              setStep("verification");
              setFeedback(t("A verification code has been sent to your email address."));
              return;
            }
          }
        }
      }

      if (!session) {
        setFeedback(t("Could not start your session automatically. Please try again or sign in with this account."));
        return;
      }

      await submitProfile(session.access_token, {
        email: email.trim().toLowerCase(),
        fullName: fullName.trim(),
        requestedRole: selectedRole,
        organizationPasskey: selectedRole === "SUPER_ADMIN" ? organizationPasskey.replace(/\D/g, "") : undefined,
      });
    } catch {
      setFeedback(t("Your account could not be created. Please try again."));
    } finally {
      setIsSubmitting(false);
      if (!socialRegistration) resetCaptcha();
    }
  }

  async function handleVerifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    setVerificationNotice("");
    if (!selectedRole) {
      setFeedback(t("Choose an account type to continue."));
      return;
    }
    setIsSubmitting(true);
    try {
      const { data, error } = await getSupabaseBrowserClient().auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: verificationCode.trim(),
        type: "signup",
      });
      if (error || !data.session) {
        setFeedback(t("That verification code is invalid or expired. Request a new code and try again."));
        return;
      }
      setStep("details");
      await submitProfile(data.session.access_token, {
        email: email.trim().toLowerCase(),
        fullName: fullName.trim(),
        requestedRole: selectedRole,
        organizationPasskey: selectedRole === "SUPER_ADMIN" ? organizationPasskey.replace(/\D/g, "") : undefined,
      });
    } catch {
      setFeedback(t("Your account could not be created. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendCode() {
    setFeedback("");
    setVerificationNotice("");
    if (!captchaSiteKey) {
      setFeedback(t("CAPTCHA is not configured. Set NEXT_PUBLIC_TURNSTILE_SITE_KEY in your hosting environment and redeploy."));
      return;
    }
    if (!captchaToken) {
      setShowResendCaptcha(true);
      setFeedback(t("Complete the CAPTCHA to resend the code."));
      return;
    }
    setIsSubmitting(true);
    try {
      const { error } = await getSupabaseBrowserClient().auth.resend({
        type: "signup",
        email: email.trim().toLowerCase(),
        options: { captchaToken },
      });
      if (error) {
        setFeedback(t("A new verification code could not be sent. Please wait and try again."));
        return;
      }
      setVerificationCode("");
      setVerificationNotice(t("A new verification code has been sent."));
    } catch {
      setFeedback(t("A new verification code could not be sent. Please wait and try again."));
    } finally {
      setIsSubmitting(false);
      resetCaptcha();
    }
  }

  const roleName = selectedRole ? t(roleLabels[selectedRole]) : "";
  const activeProgressStep = step === "details" ? 0 : step === "verification" ? 1 : 2;

  return (
    <main className="auth-page">
      <AuthHeader />
      <div className="auth-layout">
        <section className="auth-card registration-card">
          <div className="auth-kicker"><span /> {t(fixedRole === "SUPER_ADMIN" ? "Create your Organization account" : "Create your EVkap account")}</div>
          {selectedRole && (
            <ol aria-label={t("Registration progress")} className="registration-progress">
              {[
                { label: "Register", index: 0 },
                { label: "Verify email", index: 1 },
                { label: "Get started", index: 2 },
              ].map(({ label, index }) => (
                <li
                  className={index === activeProgressStep ? "is-active" : index < activeProgressStep ? "is-complete" : ""}
                  key={label}
                >
                  <span>{index + 1}</span>{t(label)}
                </li>
              ))}
            </ol>
          )}
          {!selectedRole ? (
            <div className="registration-role-picker">
              <h1>{t("Select account type")}</h1>
              <p className="auth-intro">{t("Choose an account type to continue.")}</p>
              <div className="registration-role-options" id="registration-role-options">
                {accountChoices.map(({ role: accountRole, description, Icon }) => (
                  <button
                    className="registration-role-option"
                    key={accountRole}
                    onClick={() => selectRegistrationRole(accountRole)}
                    type="button"
                  >
                    <span className="registration-role-icon"><Icon size={18} /></span>
                    <span className="registration-role-copy">
                      <strong>{t(roleLabels[accountRole])}</strong>
                      <small>{t(description)}</small>
                    </span>
                    <ArrowRight size={16} />
                  </button>
                ))}
              </div>
              <div className="auth-switch"><Link href={authPortalHref("/login")}>{t("Back to sign in")}</Link></div>
            </div>
          ) : (
            <>
              <div className="registration-role-heading">
                <h1>{roleName}</h1>
                {step === "details" && !fixedRole && (
                  <button className="registration-change-role" onClick={() => { setSelectedRole(null); setFeedback(""); }} type="button">
                    {t("Change account type")}
                  </button>
                )}
              </div>
              <p className="auth-intro">
                {approvalRequired
                  ? t("An administrator must approve this workspace request before it becomes active.")
                  : t("Register for this workspace")}
              </p>

              {step === "details" && selectedRole !== "SUPER_ADMIN" && <SocialAuthButtons flow="register" onError={setFeedback} role={selectedRole} />}

              {step === "complete" ? (
                <div className="registration-complete" role="status">
                  <strong>{approvalRequired ? t("Application submitted") : t("Your account has been created.")}</strong>
                  <p>{approvalRequired
                    ? t("An administrator must approve this workspace request before it becomes active.")
                    : t("Your account has been created.")}</p>
                  <Link className="auth-submit registration-link-button" href={authPortalHref(selectedRole === "SUPER_ADMIN" ? "/login/organization" : `/login?role=${selectedRole}`)}>
                    {t("Sign in")} <ArrowRight size={16} />
                  </Link>
                </div>
              ) : step === "verification" ? (
                <form className="auth-form" onSubmit={handleVerifyCode}>
                  <p className="auth-intro">{t("Enter the verification code sent to")} <strong>{email}</strong>.</p>
                  <label className="auth-field">
                    <span>{t("Email verification code")}</span>
                    <span className="auth-input-wrap"><Mail size={17} /><input autoComplete="one-time-code" inputMode="numeric" maxLength={8} onChange={(event) => setVerificationCode(event.target.value)} required value={verificationCode} /></span>
                  </label>
                  {showResendCaptcha && (
                    <AuthCaptcha
                      ref={captchaRef}
                      siteKey={captchaSiteKey}
                      token={captchaToken}
                      feedback={captchaFeedback}
                      instruction="Complete the CAPTCHA to resend the code."
                      completedMessage="CAPTCHA completed. Resend the code when ready."
                      onTokenChange={setCaptchaToken}
                      onFeedbackChange={setCaptchaFeedback}
                    />
                  )}
                  <button className="auth-submit" disabled={!configured || isSubmitting} type="submit">
                    {isSubmitting ? t("Verifying…") : t("Verify email")} {!isSubmitting && <ArrowRight size={17} />}
                  </button>
                  <button className="registration-resend" disabled={isSubmitting || !captchaSiteKey} onClick={() => void handleResendCode()} type="button">{t("Resend code")}</button>
                </form>
              ) : (
                <form className="auth-form" onSubmit={handleRegister}>
                  <label className="auth-field">
                    <span>{t("Full name")}</span>
                    <span className="auth-input-wrap"><UserRound size={17} /><input autoComplete="name" maxLength={120} minLength={2} onChange={(event) => setFullName(event.target.value)} required value={fullName} /></span>
                  </label>
                  <label className="auth-field">
                    <span>{t("Email address")}</span>
                    <span className="auth-input-wrap"><Mail size={17} /><input autoComplete="email" onChange={(event) => { setEmail(event.target.value); setExistingAccountSignIn(false); }} required type="email" value={email} /></span>
                  </label>
                  {selectedRole === "SUPER_ADMIN" && (
                    <OrganizationPasskeyInput
                      invalid={organizationPasskeyInvalid}
                      onChange={(value) => {
                        setOrganizationPasskey(value);
                        setOrganizationPasskeyInvalid(false);
                        setFeedback("");
                      }}
                      status={organizationPasskeyValidation.status}
                      statusMessage={organizationPasskeyValidation.message}
                      value={organizationPasskey}
                    />
                  )}
                  {!socialRegistration && <label className="auth-field">
                    <span>{t("Password")}</span>
                    <span className="auth-input-wrap"><KeyRound size={17} /><input autoComplete="new-password" maxLength={72} minLength={6} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} /></span>
                  </label>}
                  {!socialRegistration && <label className="auth-field">
                    <span>{t("Confirm password")}</span>
                    <span className="auth-input-wrap"><KeyRound size={17} /><input autoComplete="new-password" maxLength={72} minLength={6} onChange={(event) => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} /></span>
                  </label>}
                  {!socialRegistration && (
                    <AuthCaptcha
                      ref={captchaRef}
                      siteKey={captchaSiteKey}
                      token={captchaToken}
                      feedback={captchaFeedback}
                      onTokenChange={setCaptchaToken}
                      onFeedbackChange={setCaptchaFeedback}
                    />
                  )}
                  {!socialRegistration && <p className="registration-password-note">{t("Use at least 6 characters.")}</p>}
                  <button
                    className="auth-submit"
                    disabled={!configured || isSubmitting || (!socialRegistration && (!captchaSiteKey || !captchaToken)) || (selectedRole === "SUPER_ADMIN" && (organizationPasskeyInvalid || organizationPasskeyValidation.status !== "valid"))}
                    type="submit"
                  >
                    {isSubmitting ? t("Creating account…") : t(socialRegistration ? "Continue" : "Create account")}
                    {!isSubmitting && <ArrowRight size={17} />}
                  </button>
                </form>
              )}

              {feedback && step !== "complete" && <div className="auth-feedback auth-feedback-error" role="alert">{feedback}</div>}
              {verificationNotice && <p className="registration-feedback" role="status">{verificationNotice}</p>}
              {feedback && step === "complete" && <p className="registration-feedback" role="status">{feedback}</p>}
              {!configured && step !== "complete" && (
                <div className="auth-feedback auth-feedback-error" role="alert">
                  {t("Sign-in is not configured. Add the Supabase URL and public key to .env.local.")}
                </div>
              )}
              {step !== "complete" && (
                <div className="auth-switch">
                  <span>{t("Already have an account?")} <Link href={authPortalHref(selectedRole === "SUPER_ADMIN" ? "/login/organization" : `/login?role=${selectedRole}`)}>{t("Log in")}</Link></span>
                </div>
              )}
            </>
          )}
        </section>
      </div>
      <footer className="auth-footer"><Link aria-label="EVkap home" className="auth-footer-home" href={mainSiteHref("/")}><ProjectLogo className="brand-logo-auth-footer" /></Link><span>{t("Local rides, built around your community.")}</span></footer>
    </main>
  );
}
