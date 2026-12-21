import type { Metadata, Viewport } from "next";
import { AuthLocaleProvider } from "@/components/auth-locale";
import { BrandTransitionProvider } from "@/components/brand-transition";
import "./globals.css";

export const metadata: Metadata = {
  title: "EVkap",
  description: "Zone-based electric vehicle fleet management and commute scheduling for communities in Bangladesh.",
  applicationName: "EVkap",
  manifest: "/manifest.json",
  icons: {
    icon: "/title.png",
    shortcut: "/title.png",
    apple: "/title.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#1267b7",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://maps.googleapis.com" />
        <link rel="preconnect" href="https://maps.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body><AuthLocaleProvider><BrandTransitionProvider>{children}</BrandTransitionProvider></AuthLocaleProvider></body>
    </html>
  );
}
