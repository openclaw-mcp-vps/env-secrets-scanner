import type { Metadata } from "next";
import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const headingFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading",
  weight: ["400", "500", "600", "700"],
});

const monoFont = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Env Secrets Scanner",
    template: "%s | Env Secrets Scanner",
  },
  description:
    "One-click GitHub secret scanning for solo builders. Detect leaked API keys in commit history, monitor new pushes, and get clean remediation guidance.",
  applicationName: "Env Secrets Scanner",
  keywords: [
    "GitHub secret scanner",
    "API key leak detection",
    "commit history security",
    "security audit",
    "indie hacker security",
  ],
  openGraph: {
    title: "Env Secrets Scanner",
    description:
      "Scan your repositories for exposed AWS, Stripe, OpenAI, and other credentials across full commit history with actionable remediation.",
    type: "website",
    url: "/",
    siteName: "Env Secrets Scanner",
    images: [
      {
        url: "/og-card.svg",
        width: 1200,
        height: 630,
        alt: "Env Secrets Scanner dashboard preview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Env Secrets Scanner",
    description:
      "Hosted secret scanning for GitHub repos. Full history + push watchdog + remediation guidance.",
    images: ["/og-card.svg"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${headingFont.variable} ${monoFont.variable} dark`}
      suppressHydrationWarning
    >
      <body>{children}</body>
    </html>
  );
}
