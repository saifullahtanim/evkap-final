import type { Metadata } from "next";
import { HowItWorksPage } from "@/components/how-it-works-page";

export const metadata: Metadata = {
  title: "How EVkap works | EVkap",
  description: "See how to choose a service area, request a local ride, and keep each trip within one community.",
};

export default function Page() {
  return <HowItWorksPage />;
}
