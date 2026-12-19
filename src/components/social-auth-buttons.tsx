"use client";

import { useState } from "react";
import type { AccountRole } from "@/lib/account";
import { isSupabaseBrowserConfigured } from "@/lib/supabase-browser";
import { startSocialAuth } from "@/lib/social-auth";
import { useAuthLocale } from "@/components/auth-locale";
import { apiUrl } from "@/lib/api-client";

type SocialAuthButtonsProps = {
  role: AccountRole;
  flow: "login" | "register";
  onError: (message: string) => void;
  superAdminCode?: string;
};

export function SocialAuthButtons({ role, flow, onError, superAdminCode }: SocialAuthButtonsProps) {
  const { t } = useAuthLocale();
  const configured = isSupabaseBrowserConfigured();
  const [pendingProvider, setPendingProvider] = useState("");
  const superAdminCodeRequired = role === "SUPER_ADMIN" && flow === "login";

  async function signInWithProvider(provider: "google" | "facebook") {
    if (role === "SUPER_ADMIN" && (!superAdminCode || superAdminCode.length !== 6)) {
      onError(t("Enter the 6-digit Super Admin setup code."));
      return;
    }
    if (role === "SUPER_ADMIN" && flow === "login") {
      const response = await fetch(apiUrl("/api/auth/verify-super-admin-code"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: superAdminCode }),
      });
      if (!response.ok) {
        onError(t("The Super Admin setup code is invalid."));
        return;
      }
    }
    setPendingProvider(provider);
    onError("");
    try {
      const { error } = await startSocialAuth(provider, role, flow, window.location.origin);
      if (error) {
        onError(t("Social sign-in could not be started. Check provider setup and try again."));
        setPendingProvider("");
      }
    } catch {
      onError(t("Social sign-in could not be started. Check provider setup and try again."));
      setPendingProvider("");
    }
  }

  return (
    <div className="social-auth">
      <div className="social-auth-buttons">
        <button
          aria-label={t("Continue with Google")}
          className="social-auth-button"
          disabled={!configured || !!pendingProvider || (superAdminCodeRequired && superAdminCode?.length !== 6)}
          onClick={() => void signInWithProvider("google")}
          type="button"
        >
          <svg           aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285F4" d="M21.6 12.23c0-.72-.06-1.42-.18-2.09H12v3.96h5.38a4.6 4.6 0 0 1-2 3.02v2.47h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z" /><path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.41l-3.24-2.47c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.58-4.12H3.08v2.55A10 10 0 0 0 12 22Z" /><path fill="#FBBC05" d="M6.42 13.96a6.01 6.01 0 0 1 0-3.92V7.49H3.08a10 10 0 0 0 0 9.02l3.34-2.55Z" /><path fill="#EA4335" d="M12 5.92c1.47 0 2.79.5 3.83 1.52l2.87-2.87A9.58 9.58 0 0 0 12 2a10 10 0 0 0-8.92 5.49l3.34 2.55C7.2 7.68 9.4 5.92 12 5.92Z" /></svg>
          {pendingProvider === "google" ? t("Connecting…") : t("Continue with Google")}
        </button>
        <button
          aria-label={t("Continue with Facebook")}
          className="social-auth-button"
          disabled={!configured || !!pendingProvider || (superAdminCodeRequired && superAdminCode?.length !== 6)}
          onClick={() => void signInWithProvider("facebook")}
          type="button"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.66 4.52-4.66 1.31 0 2.68.23 2.68.23v2.95h-1.51c-1.49 0-1.95.92-1.95 1.87V12h3.32l-.53 3.47h-2.79v8.38A12 12 0 0 0 24 12Z" /><path fill="#fff" d="m16.65 15.47.53-3.47h-3.32V9.75c0-.95.46-1.87 1.95-1.87h1.51V4.93s-1.37-.23-2.68-.23c-2.73 0-4.52 1.66-4.52 4.66V12H7.08v3.47h3.04v8.38a12.1 12.1 0 0 0 3.74 0v-8.38h2.79Z" /></svg>
          {pendingProvider === "facebook" ? t("Connecting…") : t("Continue with Facebook")}
        </button>
      </div>
      <div className="social-auth-divider"><span>{t(flow === "login" ? "Or sign in with email" : "Or register with email")}</span></div>
    </div>
  );
}
