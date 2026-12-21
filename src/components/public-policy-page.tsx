"use client";

import { FileText, ShieldCheck } from "lucide-react";
import type { CSSProperties } from "react";
import { PublicInfoShell } from "@/components/public-info-shell";
import { useAuthLocale } from "@/components/auth-locale";

type PolicyType = "terms" | "privacy";

const policyContent = {
  terms: {
    eyebrow: "USING EVKAP",
    title: "Terms of Service",
    intro: "Clear guidelines help passengers, drivers, and community teams coordinate local rides.",
    summaryTitle: "Before requesting a ride",
    summaryBody: "Use your own account, choose one service area, and wait for the driver or community team to confirm the request.",
    sections: [
      {
        title: "Your account",
        body: "Use your own account and keep your name and contact details current. Keep your password private; do not use another person's account or share yours.",
      },
      {
        title: "Making a request",
        body: "Choose a pickup and destination you can reach, and enter them as accurately as you can. Sending a request does not reserve a vehicle or confirm a ride; check its status for updates.",
      },
      {
        title: "When a ride is confirmed",
        body: "A ride is confirmed only after the driver or community team accepts it. If a detail changes, contact the driver or community team using the available ride options.",
      },
      {
        title: "Service areas",
        body: "Each request belongs to one selected service area. Pickup and destination must both be inside it; EVkap does not connect rides across communities.",
      },
      {
        title: "Availability",
        body: "Rides depend on drivers and vehicles available in your area. A request may take time or may not be accepted, so follow the status shown in your account.",
      },
      {
        title: "Respect and safety",
        body: "Treat passengers, drivers, and community staff respectfully, and follow local rules. EVkap is not an emergency service. For urgent help, contact local emergency services.",
      },
      {
        title: "Updates to these terms",
        body: "We may revise these terms when the service changes. The date at the top shows when this page was last updated; check here for the current version.",
      },
    ],
  },
  privacy: {
    eyebrow: "YOUR PRIVACY",
    title: "Privacy Policy",
    intro: "Here is what information EVkap uses to organize rides, and who can access it.",
    summaryTitle: "What happens to your information",
    summaryBody: "Account, ride, and location details help coordinate trips. You can choose a service area manually if you do not want to share your device location.",
    sections: [
      {
        title: "Information EVkap uses",
        body: "Your profile includes details such as your name, email, account role, and community. Ride requests can include pickup and destination details and the request status so the trip can be coordinated.",
      },
      {
        title: "Location and permissions",
        body: "If you allow location access, EVkap can use your device location to suggest a nearby service area or help check ride locations. You can choose an area or place manually instead. Change or revoke location permission in your browser or device settings.",
      },
      {
        title: "Who can see ride details",
        body: "Ride details are available to the people who need them to coordinate the trip, including the passenger, assigned driver, and community administrators.",
      },
      {
        title: "Services that support EVkap",
        body: "EVkap uses Supabase for authentication and data storage, Google Maps for map features, and Cloudflare Turnstile through Supabase Auth for CAPTCHA.",
      },
      {
        title: "Account access",
        body: "Access to account and ride information depends on the role assigned to your account and the needs of the trip. Keep your sign-in details private and contact your Organization administrator if you have a concern about account access.",
      },
      {
        title: "Your choices and requests",
        body: "You can manage location permission in your browser or device settings and choose a service area manually. To ask about your information or request a correction or deletion, contact your Organization administrator.",
      },
      {
        title: "Changes to this policy",
        body: "We may update this policy as EVkap changes. The date at the top shows the latest revision, so check this page for the current explanation of how information is used.",
      },
    ],
  },
} satisfies Record<PolicyType, {
  eyebrow: string;
  title: string;
  intro: string;
  summaryTitle: string;
  summaryBody: string;
  sections: { title: string; body: string }[];
}>;

export function PublicPolicyPage({ type }: { type: PolicyType }) {
  const { t } = useAuthLocale();
  const policy = policyContent[type];
  const Icon = type === "terms" ? FileText : ShieldCheck;

  return (
    <PublicInfoShell activePage={type}>
      <section aria-labelledby="policy-page-title" className="policy-page">
        <header className="policy-page-heading" data-reveal>
          <div className="policy-page-heading-copy">
            <span className="how-kicker"><span />{t(policy.eyebrow)}</span>
            <h1 id="policy-page-title">{t(policy.title)}</h1>
            <p>{t(policy.intro)}</p>
            <small>{t("Last updated: December 20, 2026")}</small>
          </div>
          <aside aria-label={t("At a glance")} className="policy-page-summary">
            <span className="policy-page-summary-icon"><Icon size={22} /></span>
            <strong>{t(policy.summaryTitle)}</strong>
            <p>{t(policy.summaryBody)}</p>
            <div className="policy-page-note"><ShieldCheck size={16} /><span>{t("Plain-language service information. For questions about the service, contact your Organization administrator.")}</span></div>
          </aside>
        </header>
        <div className="policy-page-layout">
          <nav aria-label={t("On this page")} className="policy-page-toc">
            <strong>{t("On this page")}</strong>
            <div>
              {policy.sections.map((section, index) => (
                <a href={`#policy-section-${index + 1}`} key={section.title}>
                  <span>{String(index + 1).padStart(2, "0")}</span>{t(section.title)}
                </a>
              ))}
            </div>
          </nav>
          <div className="policy-page-sections">
            {policy.sections.map((section, index) => (
              <article
                className="how-policy-card policy-page-card"
                data-reveal
                id={`policy-section-${index + 1}`}
                key={section.title}
                style={{ "--reveal-delay": `${index * 60}ms` } as CSSProperties}
              >
                <div className="how-policy-label"><Icon size={16} /><span>{String(index + 1).padStart(2, "0")}</span></div>
                <h2>{t(section.title)}</h2>
                <p>{t(section.body)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </PublicInfoShell>
  );
}
