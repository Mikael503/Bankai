import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { DemoBanner } from "@/components/DemoBanner";
import { getRepository, isDemoMode } from "@/lib/repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Suivi des frais de scolarité",
  description: "Suivi des paiements et des relances pour les écoles privées du Bénin.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#17603f",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getRepository().getSession();

  return (
    <html lang="fr">
      <body>
        <DemoBanner demo={isDemoMode()} />
        <main className="mx-auto max-w-2xl px-3 pb-24 pt-4">{children}</main>
        {session ? <BottomNav /> : null}
      </body>
    </html>
  );
}
