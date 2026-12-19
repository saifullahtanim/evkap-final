"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, CarFront, KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { AuthHeader } from "@/components/auth-header";
import { useAuthLocale } from "@/components/auth-locale";
import { ProjectLogo } from "@/components/project-logo";
import { apiUrl } from "@/lib/api-client";
import { getSupabaseBrowserClient, isSupabaseBrowserConfigured } from "@/lib/supabase-browser";
import { isPasswordValid } from "@/lib/password-policy";
import type { AccountRole } from "@/lib/account";
import { SocialAuthButtons } from "@/components/social-auth-buttons";

const roleLabels: Record<AccountRole, string> = {
  PASSENGER: "Passenger",
  DRIVER: "Driver",
  COMMUNITY_ADMIN: "Community Admin",
  SUPER_ADMIN: "Super Admin",
};

const accountChoices = [
  { role: "PASSENGER", description: "Book and manage your rides", Icon: UserRound },
  { role: "DRIVER", description: "Manage shifts and ride requests", Icon: CarFront },
  { role: "COMMUNITY_ADMIN", description: "Manage a community fleet", Icon: Building2 },
  { role: "SUPER_ADMIN", description: "Manage the EVkap network", Icon: ShieldCheck },
] satisfies { role: AccountRole; description: string; Icon: typeof UserRound }[];

type ApiResponse = {
  error?: string;
  approvalRequired?: boolean;
};

type RegistrationProfile = {
  email: string;
  fullName: string;
  requestedRole: AccountRole;
  superAdminCode?: string;
};

export function RegistrationForm() {
  const { t } = useAuthLocale();
  const router = useRouter();
  const configured = isSupabaseBrowserConfigured();
  const [selectedRole, setSelectedRole] = useState<AccountRole | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [superAdminCode, setSuperAdminCode] = useState(["", "", "", "", "", ""]);
  const superAdminCodeValue = superAdminCode.join("");
  const [superAdminCodeStatus, setSuperAdminCodeStatus] = useState<"idle" | "checking" | "valid" | "invalid" | "error">("idle");
  const [verifiedSuperAdminCode, setVerifiedSuperAdminCode] = useState("");
  const [step, setStep] = useState<"details" | "verification" | "complete">("details");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [socialRegistration, setSocialRegistration] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState("");
  const socialRegistrationStarted = useRef(false);
  const registrationOtpInputs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (selectedRole !== "SUPER_ADMIN" || superAdminCodeValue.length !== 6) {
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
  }, [selectedRole, superAdminCodeValue]);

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
        superAdminCode: registration.superAdminCode,
      }),
    });
    const result = await response.json() as ApiResponse;
    if (!response.ok) {
      setFeedback(t(result.error ?? "Your account could not be created. Please try again."));
      return;
    }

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
    router.replace("/");
    router.refresh();
  }, [router, t]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("social") !== "register" || socialRegistrationStarted.current) return;
    const requestedRole = params.get("role");
    if (!requestedRole || !accountChoices.some((choice) => choice.role === requestedRole)) {
      setFeedback(t("Choose an account type to continue."));
      return;
    }

    socialRegistrationStarted.current = true;
    const role = requestedRole as AccountRole;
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

        if (registration.email && registration.fullName.length >= 2 && role !== "SUPER_ADMIN") {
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
  }, [submitProfile, t]);

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    if (!selectedRole) return;
    if (fullName.trim().length < 2 || !email.trim()) {
      setFeedback(t("Enter a valid full name and email address."));
      return;
    }
    if (selectedRole === "SUPER_ADMIN") {
      if (superAdminCodeValue.length !== 6) {
        setFeedback(t("Enter the Super Admin setup code."));
        return;
      }
      if (superAdminCodeStatus !== "valid" || verifiedSuperAdminCode !== superAdminCodeValue) {
        setFeedback(t(superAdminCodeStatus === "invalid" ? "The Super Admin setup code is invalid." : "Verify the setup code before creating your account."));
        return;
      }
    }
    if (!socialRegistration && !isPasswordValid(password)) {
      setFeedback(t("Choose a password with at least 6 characters."));
      return;
    }
    if (!socialRegistration && password !== confirmPassword) {
      setFeedback(t("Passwords do not match."));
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
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { full_name: fullName.trim(), requested_role: selectedRole } },
        });
        if (signUpError) {
          const accountAlreadyExists = signUpError.code === "user_already_exists"
            || /already (registered|exists)/i.test(signUpError.message);
          if (!accountAlreadyExists) {
            setFeedback(t("Your account could not be created. Please try again."));
            return;
          }

          const { data: existingAccountData, error: existingAccountError } = await supabase.auth.signInWithPassword({
            email: email.trim().toLowerCase(),
            password,
          });
          if (existingAccountError) {
            setFeedback(t("This email already has an account. Enter its existing password to continue with the selected role."));
            return;
          }
          session = existingAccountData.session;
        } else {
          session = signUpData.session;
          if (!session) {
            setStep("verification");
            setFeedback(t("A verification code has been sent to your email address."));
            return;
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
        superAdminCode: selectedRole === "SUPER_ADMIN" ? superAdminCodeValue : undefined,
      });
    } catch {
      setFeedback(t("Your account could not be created. Please try again."));
    } finally {
      setIsSubmitting(false);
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
        superAdminCode: selectedRole === "SUPER_ADMIN" ? superAdminCodeValue : undefined,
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
    setIsSubmitting(true);
    try {
      const { error } = await getSupabaseBrowserClient().auth.resend({
        type: "signup",
        email: email.trim().toLowerCase(),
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
    }
  }

  const roleName = selectedRole ? t(roleLabels[selectedRole]) : "";
  const activeProgressStep = step === "details" ? 0 : step === "verification" ? 1 : 2;

  return (
    <main className="auth-page">
      <AuthHeader />
      <div className="auth-layout">
        <section className="auth-card registration-card">
          <div className="auth-kicker"><span /> {t("Create your EVkap account")}</div>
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
                    onClick={() => setSelectedRole(accountRole)}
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
              <div className="auth-switch"><Link href="/login">{t("Back to sign in")}</Link></div>
            </div>
          ) : (
            <>
              <div className="registration-role-heading">
                <h1>{roleName}</h1>
                {step === "details" && (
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

              {step === "details" && <SocialAuthButtons flow="register" onError={setFeedback} role={selectedRole} />}

              {step === "complete" ? (
                <div className="registration-complete" role="status">
                  <strong>{approvalRequired ? t("Application submitted") : t("Your account has been created.")}</strong>
                  <p>{approvalRequired
                    ? t("An administrator must approve this workspace request before it becomes active.")
                    : t("Your account has been created.")}</p>
                  <Link className="auth-submit registration-link-button" href={approvalRequired ? `/login/${selectedRole.toLowerCase().replaceAll("_", "-")}` : "/login"}>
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
                  <button className="auth-submit" disabled={!configured || isSubmitting} type="submit">
                    {isSubmitting ? t("Verifying…") : t("Verify email")} {!isSubmitting && <ArrowRight size={17} />}
                  </button>
                  <button className="registration-resend" disabled={isSubmitting} onClick={() => void handleResendCode()} type="button">{t("Resend code")}</button>
                </form>
              ) : (
                <form className="auth-form" onSubmit={handleRegister}>
                  <label className="auth-field">
                    <span>{t("Full name")}</span>
                    <span className="auth-input-wrap"><UserRound size={17} /><input autoComplete="name" maxLength={120} minLength={2} onChange={(event) => setFullName(event.target.value)} required value={fullName} /></span>
                  </label>
                  <label className="auth-field">
                    <span>{t("Email address")}</span>
                    <span className="auth-input-wrap"><Mail size={17} /><input autoComplete="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} /></span>
                  </label>
                  {!socialRegistration && <label className="auth-field">
                    <span>{t("Password")}</span>
                    <span className="auth-input-wrap"><KeyRound size={17} /><input autoComplete="new-password" maxLength={72} minLength={6} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} /></span>
                  </label>}
                  {!socialRegistration && <label className="auth-field">
                    <span>{t("Confirm password")}</span>
                    <span className="auth-input-wrap"><KeyRound size={17} /><input autoComplete="new-password" maxLength={72} minLength={6} onChange={(event) => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} /></span>
                  </label>}
                  {!socialRegistration && <p className="registration-password-note">{t("Use at least 6 characters.")}</p>}
                  {selectedRole === "SUPER_ADMIN" && (
                    <section
                      className={`super-admin-passkey-panel${superAdminCodeStatus === "valid" && verifiedSuperAdminCode === superAdminCodeValue ? " is-valid" : ""}${superAdminCodeStatus === "invalid" || superAdminCodeStatus === "error" ? " is-invalid" : ""}`}
                      aria-labelledby="super-admin-passkey-heading"
                    >
                      <div className="super-admin-passkey-heading">
                        <span className="super-admin-passkey-icon"><ShieldCheck size={18} /></span>
                        <span className="super-admin-passkey-copy">
                          <strong id="super-admin-passkey-heading">{t("Protected Super Admin setup")}</strong>
                          <small>{t("This setup code activates your Super Admin account.")}</small>
                        </span>
                        <span className="super-admin-passkey-required">{t("Required")}</span>
                      </div>
                      <label className="auth-field">
                        <span>{t("Super Admin setup code")}</span>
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
                                if (digit && index < 5) registrationOtpInputs.current[index + 1]?.focus();
                              }}
                              onKeyDown={(event) => {
                                if (event.key === "Backspace" && index > 0 && !superAdminCode[index]) {
                                  registrationOtpInputs.current[index - 1]?.focus();
                                }
                              }}
                              onPaste={(event) => {
                                event.preventDefault();
                                const digits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                                setSuperAdminCode(Array.from({ length: 6 }, (_, digitIndex) => digits[digitIndex] ?? ""));
                                registrationOtpInputs.current[Math.min(digits.length, 5)]?.focus();
                              }}
                              ref={(element) => { registrationOtpInputs.current[index] = element; }}
                              type="text"
                              value={superAdminCode[index] ?? ""}
                            />
                          ))}
                        </div>
                      </label>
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
                  <button
                    className="auth-submit"
                    disabled={!configured || isSubmitting || (selectedRole === "SUPER_ADMIN" && (superAdminCodeStatus !== "valid" || verifiedSuperAdminCode !== superAdminCodeValue))}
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
                  <span>{t("Already have an account?")} <Link href={`/login/${selectedRole.toLowerCase().replaceAll("_", "-")}`}>{t("Log in")}</Link></span>
                </div>
              )}
            </>
          )}
        </section>
      </div>
      <footer className="auth-footer"><Link aria-label="EVkap home" className="auth-footer-home" href="/"><ProjectLogo className="brand-logo-auth-footer" /></Link><span>{t("Local rides, built around your community.")}</span></footer>
    </main>
  );
}
