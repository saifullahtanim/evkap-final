import type { Metadata } from "next";
import { PublicPolicyPage } from "@/components/public-policy-page";

export const metadata: Metadata = {
  title: "Terms of Service | EVkap",
  description: "Plain-language terms for requesting and coordinating EVkap rides.",
};

export default function Page() {
  return <PublicPolicyPage type="terms" />;
}
