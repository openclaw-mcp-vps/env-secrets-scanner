import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import "./globals.css";

const mono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono"
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Env Secrets Scanner | Find Exposed Keys Before Attackers Do",
    template: "%s | Env Secrets Scanner"
  },
  description:
    "Connect GitHub, scan full commit history for leaked API keys and cloud credentials, and get precise remediation steps with continuous commit monitoring.",
  keywords: [
    "secret scanning",
    "github security",
    "api key leak",
    "credential exposure",
    "indie hacker security"
  ],
  openGraph: {
    title: "Env Secrets Scanner",
    description:
      "One-click GitHub secret scanning with full-history coverage, commit watchdogs, and actionable remediation.",
    type: "website",
    url: "/",
    siteName: "Env Secrets Scanner"
  },
  twitter: {
    card: "summary_large_image",
    title: "Env Secrets Scanner",
    description:
      "Stop leaked credentials from shipping. Full Git history scan + live commit watchdog."
  },
  robots: {
    index: true,
    follow: true
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${mono.variable} antialiased`}>{children}</body>
    </html>
  );
}
