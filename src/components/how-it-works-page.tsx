"use client";

import type { CSSProperties } from "react";
import { ArrowDown, CarFront, Check, MapPin, Navigation, Users } from "lucide-react";
import { PublicInfoShell } from "@/components/public-info-shell";
import { useAuthLocale } from "@/components/auth-locale";

export function HowItWorksPage() {
  const { t } = useAuthLocale();
  const steps = [
    {
      Icon: MapPin,
      title: t("Choose a service area"),
      description: t("Use your current location, or choose an area yourself."),
    },
    {
      Icon: Navigation,
      title: t("Set pickup and destination"),
      description: t("Both places need to be inside the area you selected."),
    },
    {
      Icon: CarFront,
      title: t("Send a ride request"),
      description: t("Your request goes to drivers serving that area."),
    },
    {
      Icon: Users,
      title: t("Check ride updates"),
      description: t("Follow the request and contact your driver or community team if needed."),
    },
  ];

  return (
    <PublicInfoShell activePage="how-it-works">
      <section aria-labelledby="how-hero-title" className="how-hero">
        <div className="how-hero-copy" data-reveal>
          <h1 id="how-hero-title">{t("How a local ride works")}</h1>
          <p>{t("Choose a service area, set a pickup and destination inside it, then send a request. Your community team helps coordinate the ride.")}</p>
          <div className="how-hero-actions">
            <a className="how-primary-link" href="#how-it-works">{t("See the four steps")} <ArrowDown size={16} /></a>
            <span><Check size={15} />{t("Use your location or choose manually")}</span>
          </div>
        </div>

        <figure aria-labelledby="route-figure-title" className="how-ride-preview" data-reveal>
          <div className="how-ride-preview-heading">
            <div>
              <strong id="route-figure-title">{t("A short trip around Niketan")}</strong>
              <small>{t("Example local ride")}</small>
            </div>
            <span className="how-route-same-area"><Check size={14} />{t("Same area")}</span>
          </div>
          <div aria-label={t("Example local ride")} className="how-ride-scene" role="img">
            <svg aria-hidden="true" className="how-ride-route-art" preserveAspectRatio="none" viewBox="0 0 640 260">
              <path className="how-ride-route-shadow" d="M62 197C154 197 168 104 278 123s170 65 300-50" />
              <path className="how-ride-route-line" d="M62 197C154 197 168 104 278 123s170 65 300-50" />
              <path className="how-ride-route-dashes" d="M62 197C154 197 168 104 278 123s170 65 300-50" />
            </svg>
            <div className="how-ride-stop how-ride-stop-pickup">
              <span className="how-ride-stop-icon"><MapPin size={16} /></span>
              <span><small>{t("Pickup")}</small><strong>{t("Niketan, Road 6")}</strong></span>
            </div>
            <div className="how-ride-stop how-ride-stop-destination">
              <span className="how-ride-stop-icon how-ride-stop-icon-destination"><MapPin size={16} /></span>
              <span><small>{t("Destination")}</small><strong>{t("Niketan, Road 8")}</strong></span>
            </div>
            <span aria-hidden="true" className="how-ride-vehicle"><CarFront size={21} /></span>
          </div>
          <div className="how-ride-community-note">
            <span><Users size={17} /></span>
            <p>{t("Drivers who serve this area can see your request once you send it.")}</p>
            <Check size={16} />
          </div>
          <figcaption>{t("Example route within the selected service area.")}</figcaption>
        </figure>
      </section>

      <section aria-labelledby="how-steps-title" className="how-steps-section" id="how-it-works">
        <div className="how-section-heading" data-reveal>
          <h2 id="how-steps-title">{t("A ride takes four steps.")}</h2>
          <p>{t("Here is what to do, from choosing an area to following your request.")}</p>
        </div>
        <div className="how-steps-grid">
          {steps.map(({ Icon, title, description }, index) => (
            <article className="how-step-card" data-reveal key={title} style={{ "--reveal-delay": `${index * 70}ms` } as CSSProperties}>
              <div className="how-step-card-top">
                <span className="how-step-icon"><Icon size={20} /></span>
                <span className="how-step-number">{String(index + 1).padStart(2, "0")}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

    </PublicInfoShell>
  );
}
