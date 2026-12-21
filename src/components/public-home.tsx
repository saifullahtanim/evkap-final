"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { AuthEntryModal } from "@/components/auth-entry-modal";
import { useAuthLocale } from "@/components/auth-locale";
import { ProjectLogo } from "@/components/project-logo";
import { PublicAccountMenu } from "@/components/public-account-menu";

export function PublicHome() {
  return <PublicHomeContent />;
}

function PublicHomeContent() {
  const { t } = useAuthLocale();
  const [authModalOpen, setAuthModalOpen] = useState(false);

  return (
    <main className="public-landing" id="home">
      <header className="public-landing-header">
        <Link aria-label="EVkap home" className="public-landing-brand" href="/#home">
          <ProjectLogo className="brand-logo-public" priority />
        </Link>
        <PublicAccountMenu onOpenAuth={() => setAuthModalOpen(true)} />
      </header>

      <section className="public-landing-hero">
        <div className="public-landing-copy">
          <span className="public-landing-kicker"><span /> {t("COMMUNITY RIDES, MADE SIMPLE")}</span>
          <h1>{t("Local rides, built around your community.")}</h1>
          <p>{t("Book rides, coordinate drivers, and manage your community fleet with EVkap.")}</p>
          <div className="public-landing-actions">
            <button className="public-landing-primary" onClick={() => setAuthModalOpen(true)} type="button">
              {t("Get started")} <ArrowRight size={17} />
            </button>
            <Link className="public-landing-secondary" href="/how-it-works">
              {t("Explore how it works")} <ArrowRight size={15} />
            </Link>
          </div>
        </div>

        <aside aria-label={t("Community electric vehicle rides")} className="public-landing-visual">
          <div className="public-landing-photo-primary">
            <Image
              alt={t("EVkap electric shuttle carrying passengers")}
              className="public-landing-photo-image"
              fill
              priority
              sizes="(max-width: 760px) 92vw, 50vw"
              src="/hero.png"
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
        <Link aria-label="EVkap home" className="public-footer-brand" href="/#home"><ProjectLogo className="brand-logo-public-footer" /></Link>
        <span>{t("EVkap helps organize rides in your area.")}</span>
        <nav aria-label={t("Public information links")} className="public-landing-footer-links">
          <Link href="/how-it-works">{t("How it works")}</Link>
          <Link href="/terms">{t("Terms")}</Link>
          <Link href="/privacy">{t("Privacy")}</Link>
          <Link href="/faq">{t("FAQ")}</Link>
          <Link href="/developers">{t("Developers")}</Link>
        </nav>
      </footer>
      {authModalOpen && <AuthEntryModal onClose={() => setAuthModalOpen(false)} />}
    </main>
  );
}
