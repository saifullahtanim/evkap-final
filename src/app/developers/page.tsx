import type { Metadata } from "next";
import { PublicDevelopersPage } from "@/components/public-developers-page";

export const metadata: Metadata = {
  title: "Developers | EVkap",
  description: "Meet the developers behind EVkap and visit their GitHub profiles.",
};

export default function Page() {
  return <PublicDevelopersPage />;
}
