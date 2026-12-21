"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, KeyRound } from "lucide-react";
import { AuthHeader } from "@/components/auth-header";
import { useAuthLocale } from "@/components/auth-locale";
import { ProjectLogo } from "@/components/project-logo";
import { apiUrl } from "@/lib/api-client";
import { getSupabaseBrowserClient, isSupabaseBrowserConfigured } from "@/lib/supabase-browser";
import { isPasswordValid } from "@/lib/password-policy";

export function ResetPasswordForm() {
  return <ResetPasswordContent />;
}

function ResetPasswordContent() {
  const { t } = useAuthLocale();
  const router = useRouter();
  const configured = isSupabaseBrowserConfigured();
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [passwordUpdated, setPasswordUpdated] = useState(false);

  useEffect(() => {
    let active = true;
    async function checkRecoverySession() {
      try {
        if (!configured) {
          setFeedback(t("Sign-in is not configured. Add the Supabase URL and public key to .env.local."));
          return;
        }
        const { data, error } = await getSupabaseBrowserClient().auth.getSession();
        if (!active) return;
        if (error || !data.session) {
          setFeedback(t("That password reset link is invalid or expired. Request another one."));
          return;
        }
        setHasRecoverySession(true);
      } catch {
        if (active) setFeedback(t("The reset session could not be checked. Request another password reset link."));
      } finally {
        if (active) setIsCheckingSession(false);
      }
    }

    void checkRecoverySession();
    return () => { active = false; };
  }, [configured, t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    if (!isPasswordValid(password)) {
      setFeedback(t("Choose a password with at least 6 characters."));
      return;
    }
    if (password !== confirmPassword) {
      setFeedback(t("Passwords do not match."));
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setFeedback(t("Your password could not be updated. The reset link may have expired."));
        return;
      }

      let requestCompletionFailed = false;
      try {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) {
          requestCompletionFailed = true;
        } else {
          const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", userData.user.id)
            .maybeSingle();
          if (profileError) {
            requestCompletionFailed = true;
          } else if (profile?.role === "SUPER_ADMIN") {
            const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
            if (sessionError || !sessionData.session) {
              requestCompletionFailed = true;
            } else {
              const response = await fetch(apiUrl("/api/auth/organization-password-reset"), {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${sessionData.session.access_token}`,
                },
                body: JSON.stringify({ action: "COMPLETE" }),
              });
              requestCompletionFailed = !response.ok;
            }
          }
        }
      } catch {
        requestCompletionFailed = true;
      }

      if (requestCompletionFailed) {
        setPasswordUpdated(true);
        setFeedback(t("Your password was updated, but the approval record could not be closed. Contact an Organization admin."));
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setFeedback(t("Your password could not be updated. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <AuthHeader />
      <div className="auth-layout">
        <section className="auth-card">
          <div className="auth-kicker"><span /> {t("EVKAP ACCOUNT")}</div>
          <h1>{t("Set a new password")}</h1>
          <p className="auth-intro">{t("Choose a new password for your EVkap account.")}</p>

          {feedback && (
            <div className={passwordUpdated ? "auth-feedback auth-feedback-success" : "auth-feedback auth-feedback-error"} role={passwordUpdated ? "status" : "alert"}>{feedback}</div>
          )}

          {!isCheckingSession && hasRecoverySession && !passwordUpdated && (
            <form className="auth-form" onSubmit={handleSubmit}>
              <label className="auth-field">
                <span>{t("New password")}</span>
                <span className="auth-input-wrap">
                  <KeyRound size={17} />
                  <input
                    autoComplete="new-password"
                    maxLength={72}
                    minLength={6}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    type={showPassword ? "text" : "password"}
                    value={password}
                  />
                  <button
                    aria-label={t(showPassword ? "Hide password" : "Show password")}
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((shown) => !shown)}
                    type="button"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </span>
              </label>
              <label className="auth-field">
                <span>{t("Confirm password")}</span>
                <span className="auth-input-wrap">
                  <KeyRound size={17} />
                  <input
                    autoComplete="new-password"
                    maxLength={72}
                    minLength={6}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                  />
                </span>
              </label>
              <button className="auth-submit" disabled={isSubmitting} type="submit">
                {isSubmitting ? t("Updating password…") : t("Update password")}
                {!isSubmitting && <ArrowRight size={17} />}
              </button>
            </form>
          )}

          {!isCheckingSession && (!hasRecoverySession || passwordUpdated) && (
            <div className="auth-switch"><Link href="/login">{t("Back to sign in")}</Link></div>
          )}
        </section>
      </div>
      <footer className="auth-footer"><Link aria-label="EVkap home" className="auth-footer-home" href="/"><ProjectLogo className="brand-logo-auth-footer" /></Link><span>{t("Local rides, built around your community.")}</span></footer>
    </main>
  );
}
