"use client";

import { ArrowUpRight, Code2, Users } from "lucide-react";
import { PublicInfoShell } from "@/components/public-info-shell";
import { useAuthLocale } from "@/components/auth-locale";

const developers = [
  { name: "Saifulla Tanim", username: "saifullahtanim", href: "https://github.com/saifullahtanim" },
  { name: "Md. Kawsar Ahmed", username: "gokawsar", href: "https://github.com/gokawsar" },
  { name: "Easrat Jahan Afrina", username: "esratafrina", href: "https://github.com/esratafrina" },
] as const;

export function PublicDevelopersPage() {
  const { t } = useAuthLocale();

  return (
    <PublicInfoShell activePage="developers">
      <section aria-labelledby="developers-page-title" className="public-developers-page">
        <header className="public-developers-heading">
          <div className="public-developers-heading-copy">
            <span className="how-kicker"><span />{t("THE PEOPLE BEHIND EVKAP")}</span>
            <h1 id="developers-page-title">{t("Meet the team that built EVkap.")}</h1>
            <p>{t("Get to know the developers and visit their GitHub profiles.")}</p>
          </div>
          <div aria-hidden="true" className="public-developers-art">
            <span className="public-developers-orbit public-developers-orbit-outer" />
            <span className="public-developers-orbit public-developers-orbit-inner" />
            <span className="public-developers-art-center"><Users size={31} strokeWidth={1.6} /></span>
            <span className="public-developers-node public-developers-node-one">ST</span>
            <span className="public-developers-node public-developers-node-two">MK</span>
            <span className="public-developers-node public-developers-node-three">EJ</span>
          </div>
        </header>

        <div className="public-developers-roster-heading">
          <div>
            <span>{t("OUR TEAM")}</span>
            <h2>{t("Meet the developers")}</h2>
          </div>
          <span className="public-developers-count"><i />03 {t("developers")}</span>
        </div>

        <div className="public-developers-grid">
          {developers.map(({ name, username, href }, index) => (
            <article
              className="public-developer-card"
              key={username}
            >
              <div className="public-developer-card-top">
                <span className="public-developer-index">{String(index + 1).padStart(2, "0")}</span>
                <span className="public-developer-type"><Code2 aria-hidden="true" size={14} />{t("DEVELOPER")}</span>
              </div>
              <span aria-hidden="true" className="public-developer-mark">{name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span>
              <h2>{name}</h2>
              <p>@{username}</p>
              <a aria-label={`${t("View GitHub profile")}: ${name}`} href={href} rel="noopener noreferrer" target="_blank">
                <Code2 aria-hidden="true" size={17} />
                <span>{t("View GitHub profile")}</span>
                <ArrowUpRight aria-hidden="true" className="public-developer-link-arrow" size={16} />
              </a>
            </article>
          ))}
        </div>
      </section>
    </PublicInfoShell>
  );
}
