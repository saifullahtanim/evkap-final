"use client";

import { useState } from "react";
import { ChevronDown, MessageCircleQuestion } from "lucide-react";
import { PublicInfoShell } from "@/components/public-info-shell";
import { useAuthLocale } from "@/components/auth-locale";

const faqItems = [
  {
    question: "What is EVkap?",
    answer: "EVkap helps communities coordinate local electric-vehicle rides. Passengers request rides, while drivers and community teams manage them in the selected service area.",
  },
  {
    question: "How do I request a ride?",
    answer: "Sign in as a passenger, choose a service area, then set a pickup and destination inside that same area. Submit the request and follow its status in your account.",
  },
  {
    question: "Can a ride go between different communities?",
    answer: "No. Each request stays in the service area you selected. Both pickup and destination must be inside it, and the request is sent to drivers serving that area.",
  },
  {
    question: "Is my ride confirmed as soon as I request it?",
    answer: "Not immediately. A ride is confirmed only after a driver or community team accepts it. Check the request status for updates.",
  },
  {
    question: "Do I have to share my device location?",
    answer: "No. Location access can help suggest a nearby service area, but you can choose the service area and places manually instead.",
  },
  {
    question: "Who can see my ride details?",
    answer: "Ride details are available to the people who need them to coordinate the trip, including you, the assigned driver, and community administrators.",
  },
  {
    question: "What if no driver is available?",
    answer: "Rides depend on drivers and vehicles available in your service area. Follow the status shown in your account, and contact your community team if you need help.",
  },
  {
    question: "Is EVkap an emergency service?",
    answer: "No. EVkap does not replace emergency services. If you need urgent help, contact your local emergency service.",
  },
] as const;

export function PublicFaqPage() {
  const { t } = useAuthLocale();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <PublicInfoShell activePage="faq">
      <section aria-labelledby="faq-page-title" className="public-faq-page">
        <header className="public-faq-heading">
          <div className="public-faq-heading-copy">
            <span className="how-kicker"><span />{t("HELP CENTER")}</span>
            <h1 id="faq-page-title">{t("Common questions, clear answers.")}</h1>
            <p>{t("Quick answers about service areas, ride requests, and using EVkap.")}</p>
          </div>
          <div aria-hidden="true" className="public-faq-art">
            <span className="public-faq-art-orbit public-faq-art-orbit-outer" />
            <span className="public-faq-art-orbit public-faq-art-orbit-inner" />
            <span className="public-faq-art-dot public-faq-art-dot-one" />
            <span className="public-faq-art-dot public-faq-art-dot-two" />
            <span className="public-faq-art-icon"><MessageCircleQuestion size={36} strokeWidth={1.6} /></span>
          </div>
        </header>

        <div className="public-faq-list">
          {faqItems.map(({ question, answer }, index) => {
            const isOpen = openIndex === index;
            const answerId = `faq-answer-${index + 1}`;

            return (
              <article
                className={`public-faq-item${isOpen ? " is-open" : ""}`}
                key={question}
              >
                <h2>
                  <button
                    aria-controls={answerId}
                    aria-expanded={isOpen}
                    className="public-faq-question"
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                    type="button"
                  >
                    <span className="public-faq-number">{String(index + 1).padStart(2, "0")}</span>
                    <span className="public-faq-question-text">{t(question)}</span>
                    <span aria-hidden="true" className="public-faq-chevron"><ChevronDown size={19} /></span>
                  </button>
                </h2>
                <div aria-hidden={!isOpen} className={`public-faq-answer${isOpen ? " is-open" : ""}`} id={answerId}>
                  <div className="public-faq-answer-inner">
                    <p>{t(answer)}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </PublicInfoShell>
  );
}
