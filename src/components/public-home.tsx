"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronDown, Globe2, UserRound } from "lucide-react";
import { AuthEntryModal } from "@/components/auth-entry-modal";
import { useAuthLocale } from "@/components/auth-locale";
import { ProjectLogo } from "@/components/project-logo";

export function PublicHome() {
  return <PublicHomeContent />;
}

function PublicHomeContent() {
  const { language, setLanguage, t } = useAuthLocale();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  return (
    <main className="public-landing">
      <header className="public-landing-header">
        <Link aria-label="EVkap home" className="public-landing-brand" href="/">
          <ProjectLogo className="brand-logo-public" priority />
        </Link>
        <div className="public-account-wrap">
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
              <button className="public-menu-row" onClick={() => { setAccountMenuOpen(false); setAuthModalOpen(true); }} type="button">
                <UserRound size={19} /><span>{t("Log in / Sign up")}</span><ArrowRight size={15} />
              </button>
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
      </header>

      <section className="public-landing-hero">
        <div className="public-landing-copy">
          <span className="public-landing-kicker"><span /> {t("COMMUNITY RIDES, MADE SIMPLE")}</span>
          <h1>{t("Local rides, built around your community.")}</h1>
          <p>{t("Book rides, coordinate drivers, and manage your community fleet with EVkap.")}</p>
          <div className="public-landing-actions">
            <Link className="public-landing-primary" href="/login">{t("Get started")} <ArrowRight size={17} /></Link>
            <Link className="public-landing-secondary" href="/register">{t("Create an account")}</Link>
          </div>
        </div>

        <aside aria-label={t("Community electric vehicle rides")} className="public-landing-visual">
          <div className="public-landing-photo-primary">
            <Image
              alt={t("White electric passenger shuttle in a pedestrian plaza")}
              className="public-landing-photo-image"
              fill
              priority
              sizes="(max-width: 760px) 92vw, 50vw"
              src="/evkap-rickshaw-hero.jpeg"
            />
            <div className="public-landing-photo-shade" />
            <div className="public-landing-photo-copy">
              <span>{t("COMMUNITY-FIRST ELECTRIC MOBILITY")}</span>
              <strong>{t("Cleaner journeys start close to home.")}</strong>
            </div>
          </div>
        </aside>
      </section>

      <footer className="public-landing-footer">
        <Link aria-label="EVkap home" className="public-footer-brand" href="/"><ProjectLogo className="brand-logo-public-footer" /></Link>
        <span>{t("Moving communities, one clean ride at a time.")}</span>
      </footer>
      {authModalOpen && <AuthEntryModal onClose={() => setAuthModalOpen(false)} />}
    </main>
  );
}
