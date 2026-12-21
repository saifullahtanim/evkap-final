"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useAuthLocale } from "@/components/auth-locale";
import { ProjectLogo } from "@/components/project-logo";
import { PublicAccountMenu } from "@/components/public-account-menu";
import { authPortalHref, mainSiteHref } from "@/lib/auth-routing";

type PublicInfoRoute = "how-it-works" | "terms" | "privacy" | "faq" | "developers";

export function PublicInfoShell({
  activePage,
  children,
}: {
  activePage: PublicInfoRoute;
  children: ReactNode;
}) {
  const { t } = useAuthLocale();

  useEffect(() => {
    const containers = document.querySelectorAll<HTMLElement>(".how-reveal-container");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observers: IntersectionObserver[] = [];

    containers.forEach((container) => {
      const items = container.querySelectorAll<HTMLElement>("[data-reveal]");
      if (reducedMotion || !("IntersectionObserver" in window)) {
        items.forEach((item) => item.classList.add("is-visible"));
        return;
      }

      container.classList.add("has-reveal");
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      }, { rootMargin: "0px 0px 100px 0px", threshold: 0 });
      observers.push(observer);
      items.forEach((item) => {
        const bounds = item.getBoundingClientRect();
        if (bounds.top < window.innerHeight + 100 && bounds.bottom > -100) {
          item.classList.add("is-visible");
        } else {
          observer.observe(item);
        }
      });
    });

    return () => observers.forEach((observer) => observer.disconnect());
  }, [activePage]);

  return (
    <main className="how-page how-reveal-container">
      <header className="how-header">
        <div className="how-brand-group">
          <Link aria-label="EVkap home" className="how-brand" href={mainSiteHref("/#home")}>
            <ProjectLogo className="brand-logo-public" priority />
          </Link>
          <Link className="how-back-home" href={mainSiteHref("/#home")}><ArrowLeft size={15} />{t("Back to home")}</Link>
        </div>
        <nav aria-label={t("How it works navigation")} className="how-nav">
          <Link aria-current={activePage === "how-it-works" ? "page" : undefined} href="/how-it-works">{t("How it works")}</Link>
          <Link aria-current={activePage === "terms" ? "page" : undefined} href="/terms">{t("Terms")}</Link>
          <Link aria-current={activePage === "privacy" ? "page" : undefined} href="/privacy">{t("Privacy")}</Link>
          <Link aria-current={activePage === "faq" ? "page" : undefined} href="/faq">{t("FAQ")}</Link>
          <Link aria-current={activePage === "developers" ? "page" : undefined} href="/developers">{t("Developers")}</Link>
        </nav>
        <div className="how-header-actions">
          <PublicAccountMenu
            onOpenAuth={() => window.location.assign(authPortalHref("/login"))}
            organizationLoginHref={authPortalHref("/login?role=SUPER_ADMIN")}
          />
        </div>
      </header>
      <div className="public-info-content">{children}</div>
      <footer className="how-footer">
        <Link aria-label="EVkap home" className="how-footer-brand" href={mainSiteHref("/#home")}><ProjectLogo className="brand-logo-public-footer" /></Link>
        <span>{t("EVkap helps organize rides in your area.")}</span>
        <nav aria-label={t("Public information links")}>
          <Link href="/how-it-works">{t("How it works")}</Link>
          <Link href="/terms">{t("Terms")}</Link>
          <Link href="/privacy">{t("Privacy")}</Link>
          <Link href="/faq">{t("FAQ")}</Link>
          <Link href="/developers">{t("Developers")}</Link>
          <Link href={mainSiteHref("/#home")}>{t("Back to home")}</Link>
        </nav>
      </footer>
    </main>
  );
}
