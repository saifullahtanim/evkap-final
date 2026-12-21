"use client";

import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { useAuthLocale } from "@/components/auth-locale";
import { apiUrl } from "@/lib/api-client";

const PASSKEY_LENGTH = 6;

export type OrganizationPasskeyStatus = "incomplete" | "checking" | "valid" | "invalid" | "error";

type OrganizationPasskeyInputProps = {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  status: OrganizationPasskeyStatus;
  statusMessage?: string;
};

export function useOrganizationPasskeyValidation(value: string) {
  const { t } = useAuthLocale();
  const [result, setResult] = useState<{
    value: string;
    status: OrganizationPasskeyStatus;
    message?: string;
  }>({ value: "", status: "incomplete" });
  const passkey = value.replace(/\D/g, "").slice(0, PASSKEY_LENGTH);

  useEffect(() => {
    if (passkey.length !== PASSKEY_LENGTH) {
      setResult({ value: passkey, status: "incomplete" });
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      let requestError = "";
      try {
        const response = await fetch(apiUrl("/api/auth/check-organization-passkey"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ organizationPasskey: passkey }),
          signal: controller.signal,
        });
        const payload = await response.json() as { error?: unknown; matches?: unknown };
        if (!response.ok) {
          requestError = t(typeof payload.error === "string"
            ? payload.error
            : "Could not verify the setup code. Check your connection and try again.");
          throw new Error(requestError);
        }
        if (typeof payload.matches !== "boolean") {
          throw new Error(t("Could not verify the setup code. Check your connection and try again."));
        }
        setResult({ value: passkey, status: payload.matches ? "valid" : "invalid" });
      } catch {
        if (!controller.signal.aborted) {
          setResult({
            value: passkey,
            status: "error",
            message: requestError || t("Could not verify the setup code. Check your connection and try again."),
          });
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [passkey, t]);

  if (result.value === passkey) return result;
  return {
    value: passkey,
    status: passkey.length === PASSKEY_LENGTH ? "checking" as const : "incomplete" as const,
  };
}

export function OrganizationPasskeyInput({
  value,
  onChange,
  invalid = false,
  status,
  statusMessage,
}: OrganizationPasskeyInputProps) {
  const { t } = useAuthLocale();
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(PASSKEY_LENGTH, " ").slice(0, PASSKEY_LENGTH).split("");
  const effectiveStatus = invalid ? "invalid" : status;
  const isInvalid = effectiveStatus === "invalid" || effectiveStatus === "error";
  const message = invalid
    ? t("Incorrect setup code")
    : statusMessage
      ?? (effectiveStatus === "valid"
        ? t("Setup code verified.")
        : effectiveStatus === "invalid"
          ? t("Incorrect setup code")
          : effectiveStatus === "checking"
            ? t("Checking setup code…")
            : effectiveStatus === "error"
              ? t("Could not verify the setup code. Check your connection and try again.")
              : "");

  function updateDigit(index: number, digit: string) {
    const updated = [...digits];
    updated[index] = digit || " ";
    onChange(updated.join(""));
  }

  function pasteDigits(event: ClipboardEvent<HTMLInputElement>, index: number) {
    const pastedDigits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, PASSKEY_LENGTH - index);
    if (!pastedDigits) return;
    event.preventDefault();
    const updated = [...digits];
    for (let offset = 0; offset < pastedDigits.length; offset += 1) {
      updated[index + offset] = pastedDigits[offset];
    }
    onChange(updated.join(""));
    inputs.current[Math.min(index + pastedDigits.length, PASSKEY_LENGTH - 1)]?.focus();
  }

  return (
    <div className={`super-admin-login-code${effectiveStatus === "valid" ? " is-valid" : ""}${isInvalid ? " is-invalid" : ""}`}>
      <div className="super-admin-passkey-heading">
        <span className="super-admin-passkey-icon"><ShieldCheck size={18} /></span>
        <span className="super-admin-passkey-copy">
          <strong>{t("Protected Organization setup")}</strong>
          <small>{t("This setup code activates your Organization account.")}</small>
        </span>
        <span className="super-admin-passkey-required">{t("Required")}</span>
      </div>
      <div className="super-admin-login-code-heading">
        <span>{t("Organization setup code")}</span>
        <small>{t("6 digits")}</small>
      </div>
      <div aria-label={t("Organization setup code")} className="super-admin-otp" role="group">
        {digits.map((digit, index) => (
          <input
            aria-describedby={message ? "organization-passkey-status" : undefined}
            aria-invalid={isInvalid}
            aria-label={`${t("Digit")} ${index + 1} ${t("of")} ${PASSKEY_LENGTH}`}
            autoComplete={index === 0 ? "one-time-code" : "off"}
            className="super-admin-otp-input"
            inputMode="numeric"
            key={index}
            maxLength={index === 0 ? PASSKEY_LENGTH : 1}
            onChange={(event) => {
              const enteredDigits = event.target.value.replace(/\D/g, "");
              if (enteredDigits.length > 1) {
                const pastedDigits = enteredDigits.slice(0, PASSKEY_LENGTH - index);
                const updated = [...digits];
                for (let offset = 0; offset < pastedDigits.length; offset += 1) {
                  updated[index + offset] = pastedDigits[offset];
                }
                onChange(updated.join(""));
                inputs.current[Math.min(index + pastedDigits.length, PASSKEY_LENGTH - 1)]?.focus();
                return;
              }
              updateDigit(index, enteredDigits);
              if (enteredDigits && index < PASSKEY_LENGTH - 1) inputs.current[index + 1]?.focus();
            }}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digit.trim() && index > 0) inputs.current[index - 1]?.focus();
              if (event.key === "ArrowLeft" && index > 0) inputs.current[index - 1]?.focus();
              if (event.key === "ArrowRight" && index < PASSKEY_LENGTH - 1) inputs.current[index + 1]?.focus();
            }}
            onPaste={(event) => pasteDigits(event, index)}
            pattern="[0-9]"
            ref={(element) => { inputs.current[index] = element; }}
            required
            type="text"
            value={digit.trim()}
          />
        ))}
      </div>
      {message && (
        <p
          className={`super-admin-code-status${effectiveStatus === "valid" ? " is-valid" : ""}${isInvalid ? effectiveStatus === "error" ? " is-error" : " is-invalid" : ""}`}
          id="organization-passkey-status"
          role={isInvalid ? "alert" : "status"}
        >
          {message}
        </p>
      )}
    </div>
  );
}
