import type { Metadata } from "next";
import { PublicPolicyPage } from "@/components/public-policy-page";

export const metadata: Metadata = {
  title: "Privacy Policy | EVkap",
  description: "Learn what information EVkap uses for rides and who can see it.",
};

export default function Page() {
  return <PublicPolicyPage type="privacy" />;
}
