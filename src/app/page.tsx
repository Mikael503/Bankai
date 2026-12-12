import { DashboardContent } from "@/components/DashboardContent";
import { LandingPage } from "@/components/LandingPage";
import { UnlinkedAccount } from "@/components/UnlinkedAccount";
import { homeView } from "@/lib/domain/session";
import { prices, productName, publisher } from "@/lib/legal";
import { getRepository } from "@/lib/repository";

const baseUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");

/**
 * Description structurée de la page d'accueil : identité de l'éditeur et
 * nature du service vendu, lisibles par les moteurs et les agents d'IA.
 */
function landingJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${baseUrl}/#organization`,
        name: productName,
        url: baseUrl,
        email: publisher.email,
        areaServed: { "@type": "Country", name: "Bénin" },
        address: {
          "@type": "PostalAddress",
          addressCountry: "BJ",
        },
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "assistance",
          email: publisher.email,
          availableLanguage: ["fr"],
        },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${baseUrl}/#application`,
        name: productName,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Gestion scolaire",
        operatingSystem: "Web",
        inLanguage: "fr",
        url: baseUrl,
        description:
          "Suivi des frais de scolarité pour les écoles privées du Bénin : élèves, paiements, reçus et relances WhatsApp en francs CFA.",
        publisher: { "@id": `${baseUrl}/#organization` },
        offers: {
          "@type": "Offer",
          price: prices.licenceXof,
          priceCurrency: "XOF",
          description: `Licence unique, maintenance annuelle de ${prices.maintenanceXof.toLocaleString("fr-FR")} ${prices.currency} à partir de la deuxième année, essai gratuit de ${prices.trialDays} jours.`,
          availability: "https://schema.org/InStock",
        },
      },
    ],
  };
}

export default async function HomePage() {
  const session = await getRepository().getSession();
  const view = homeView(session);
  if (view === "landing" || !session) {
    return (
      <>
        <script
          type="application/ld+json"
          // JSON statique produit par landingJsonLd(), sans entrée utilisateur.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(landingJsonLd()) }}
        />
        <LandingPage />
      </>
    );
  }
  if (view === "unlinked_account") return <UnlinkedAccount email={session.email} />;
  return <DashboardContent />;
}
