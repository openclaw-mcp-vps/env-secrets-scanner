import type { Metadata } from "next";
import Script from "next/script";
import { IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans"
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-mono"
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: "Env Secrets Scanner | Git history + webhook secret detection",
  description:
    "Scan every commit in your GitHub repository for exposed keys and credentials, then get remediation steps with live push monitoring.",
  keywords: [
    "secrets scanner",
    "github security",
    "api key leak detection",
    "repository secret audit",
    "devops security"
  ],
  openGraph: {
    title: "Env Secrets Scanner",
    description:
      "One-click GitHub scan for exposed API keys, cloud credentials, and private tokens across history + new commits.",
    url: "/",
    siteName: "Env Secrets Scanner",
    images: [
      {
        url: "/og-image.svg",
        width: 1200,
        height: 630,
        alt: "Env Secrets Scanner dashboard preview"
      }
    ],
    type: "website"
  },
  twitter: {
    card: "summary_large_image",
    title: "Env Secrets Scanner",
    description:
      "Hosted secret leak scanning with remediation tracking and live GitHub webhook monitoring.",
    images: ["/og-image.svg"]
  },
  robots: {
    index: true,
    follow: true
  },
  icons: {
    icon: "/favicon.svg"
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${ibmPlexSans.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-[#0d1117] text-slate-100 antialiased">{children}</body>
      <Script src="https://app.lemonsqueezy.com/js/lemon.js" strategy="afterInteractive" />
    </html>
  );
}
