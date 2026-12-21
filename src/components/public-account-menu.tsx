"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, ChevronDown, Globe2, UserRound } from "lucide-react";
import { useAuthLocale } from "@/components/auth-locale";
import { authPortalHref } from "@/lib/auth-routing";

export function PublicAccountMenu({
  onOpenAuth,
  organizationLoginHref = authPortalHref("/login?role=SUPER_ADMIN"),
}: {
  onOpenAuth: () => void;
  organizationLoginHref?: string;
}) {
  const { language, setLanguage, t } = useAuthLocale();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountMenuOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [accountMenuOpen]);

  return (
    <div className="public-account-wrap" ref={menuRef}>
      <button
        aria-expanded={accountMenuOpen}
        aria-controls="public-account-menu"
        aria-label={t("Open account menu")}
        className="public-account-trigger"
        onClick={() => setAccountMenuOpen((open) => !open)}
        type="button"
      >
        <UserRound size={20} />
        <ChevronDown size={14} />
      </button>
      {accountMenuOpen && (
        <div className="public-account-menu" id="public-account-menu">
          <button className="public-menu-row" onClick={() => { setAccountMenuOpen(false); onOpenAuth(); }} type="button">
            <UserRound size={19} /><span>{t("Log in / Sign up")}</span><ArrowRight size={15} />
          </button>
          <Link className="public-menu-row" href={organizationLoginHref} onClick={() => setAccountMenuOpen(false)}>
            <Building2 size={19} /><span>{t("Organization login")}</span><ArrowRight size={15} />
          </Link>
          <button
            aria-label={t("Change language")}
            className="public-menu-row"
            onClick={() => setLanguage(language === "en" ? "bn" : "en")}
            type="button"
          >
            <Globe2 size={19} /><span>{language === "en" ? t("English") : t("বাংলা")}</span><ArrowRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
