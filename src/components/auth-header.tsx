"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useAuthLocale } from "@/components/auth-locale";
import { ProjectLogo } from "@/components/project-logo";
import { mainSiteHref } from "@/lib/auth-routing";

export function AuthHeader() {
  const { language, setLanguage, t } = useAuthLocale();

  return (
    <header className="auth-topbar">
      <div className="auth-header-leading">
        <Link href={mainSiteHref("/#home")} className="auth-brand" aria-label="EVkap home">
          <ProjectLogo className="brand-logo-auth" priority />
        </Link>
        <Link className="auth-home-link" href={mainSiteHref("/#home")}><ArrowLeft size={15} />{t("Back to home")}</Link>
      </div>
      <div className="auth-header-actions">
        <div className="auth-language-switch" role="group" aria-label={t("Language")}>
          <button type="button" className={language === "en" ? "selected" : ""} aria-pressed={language === "en"} onClick={() => setLanguage("en")}>EN</button>
          <button type="button" className={language === "bn" ? "selected" : ""} aria-pressed={language === "bn"} onClick={() => setLanguage("bn")}>বাংলা</button>
        </div>
      </div>
    </header>
  );
}
