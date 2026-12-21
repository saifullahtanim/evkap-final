"use client";

import { forwardRef } from "react";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useAuthLocale } from "@/components/auth-locale";

type AuthCaptchaProps = {
  siteKey: string;
  token: string;
  feedback: string;
  instruction?: string;
  completedMessage?: string;
  onTokenChange: (token: string) => void;
  onFeedbackChange: (message: string) => void;
};

export const AuthCaptcha = forwardRef<TurnstileInstance, AuthCaptchaProps>(function AuthCaptcha(
  { siteKey, token, feedback, instruction, completedMessage, onTokenChange, onFeedbackChange },
  ref,
) {
  const { t } = useAuthLocale();

  return (
    <div className="auth-captcha-block">
      {siteKey ? (
        <>
          <Turnstile
            ref={ref}
            siteKey={siteKey}
            options={{ size: "flexible" }}
            onSuccess={(captchaToken) => {
              onTokenChange(captchaToken);
              onFeedbackChange("");
            }}
            onExpire={() => {
              onTokenChange("");
              onFeedbackChange(t("CAPTCHA verification expired. Complete it again."));
            }}
            onError={() => {
              onTokenChange("");
              onFeedbackChange(t("CAPTCHA could not load. Check your connection and try again."));
            }}
          />
          <p className={feedback ? "auth-captcha-status is-error" : "auth-captcha-status"} role={feedback ? "alert" : "status"}>
            {feedback || t(token
              ? completedMessage ?? "CAPTCHA completed."
              : instruction ?? "Complete the CAPTCHA to continue.")}
          </p>
        </>
      ) : (
        <p className="auth-captcha-status is-error" role="alert">
          {t("CAPTCHA is not configured. Set NEXT_PUBLIC_TURNSTILE_SITE_KEY in your hosting environment and redeploy.")}
        </p>
      )}
    </div>
  );
});
