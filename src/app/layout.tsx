import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { AppSidebar } from "@/components/AppSidebar";
import { BottomNav } from "@/components/BottomNav";
import { LegalFooter } from "@/components/legal/LegalFooter";
import { productName } from "@/lib/legal";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-fraunces",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const appUrl = process.env.APP_URL ?? "http://localhost:3000";

const description =
  "Suivi des frais de scolarité des écoles privées du Bénin : élèves, classes, paiements, reçus et relances WhatsApp, en francs CFA.";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: `${productName} — suivi des frais de scolarité`,
    template: `%s · ${productName}`,
  },
  description,
  applicationName: productName,
  authors: [{ name: productName }],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: productName,
    title: `${productName} — suivi des frais de scolarité`,
    description,
    url: "/",
  },
  twitter: {
    card: "summary",
    title: `${productName} — suivi des frais de scolarité`,
    description,
  },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#087AB7",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getRepository().getSession();

  return (
    <html lang="fr">
      <body className={`${fraunces.variable} ${inter.variable} font-sans`}>
        <div className="md:flex md:min-h-screen">
          {session ? <AppSidebar email={session.email} role={session.role} /> : null}
          <div className="min-w-0 flex-1">
            <main className="mx-auto max-w-2xl px-3 pb-24 pt-4 md:max-w-3xl md:px-8 md:pb-10">{children}</main>
            <LegalFooter />
          </div>
        </div>
        {session ? <BottomNav /> : null}
      </body>
    </html>
  );
}
