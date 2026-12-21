import type { Metadata } from "next";
import { PublicFaqPage } from "@/components/public-faq-page";

export const metadata: Metadata = {
  title: "FAQ | EVkap",
  description: "Answers to common questions about EVkap service areas, ride requests, and accounts.",
};

export default function Page() {
  return <PublicFaqPage />;
}
