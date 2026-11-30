import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { DemoBanner } from "@/components/DemoBanner";
import { getRepository, isDemoMode } from "@/lib/repository";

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

export const metadata: Metadata = {
  title: "Suivi des frais de scolarité",
  description: "Suivi des paiements et des relances pour les écoles privées du Bénin.",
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
        <DemoBanner demo={isDemoMode()} />
        <main className="mx-auto max-w-2xl px-3 pb-24 pt-4">{children}</main>
        {session ? <BottomNav /> : null}
      </body>
    </html>
  );
}
