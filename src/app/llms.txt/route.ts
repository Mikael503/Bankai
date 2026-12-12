import { prices, publisher } from "@/lib/legal";

export const dynamic = "force-static";

const baseUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");

const amount = (value: number) => `${value.toLocaleString("fr-FR")} ${prices.currency}`;

/**
 * Fichier de présentation destiné aux moteurs et agents d'IA : il résume le
 * service, ses tarifs et ses documents légaux en texte brut.
 */
export function GET() {
  const body = `# SchoolHub

> Logiciel en ligne de suivi des frais de scolarité pour les écoles privées du Bénin : élèves, classes, échéances, paiements, reçus et relances WhatsApp, en francs CFA.

SchoolHub est une application web destinée aux écoles privées et à leurs equipes administratives (direction, secrétariat). Chaque école dispose d'un espace isolé : elle ne voit que ses propres élèves, paiements et messages. Le service est édité depuis le Bénin et facturé en francs CFA (XOF).

## Tarifs
- Essai gratuit : ${prices.trialDays} jours, à partir de la confirmation de l'adresse e-mail du directeur.
- Licence : ${amount(prices.licenceXof)}, paiement unique.
- Maintenance : ${amount(prices.maintenanceXof)} par an, à partir de la deuxième année.
- Remboursement de la licence possible pendant ${prices.refundDays} jours après le paiement.
- Les données d'une école qui ne règle pas sa licence sont supprimées ${prices.dataRetentionDays} jours après la fin de l'essai.

## Fonctions principales
- Gestion des élèves, des classes et des années scolaires.
- Suivi des échéances et des soldes, montants en FCFA entiers.
- Enregistrement des paiements avec annulation motivée et journal d'audit.
- Reçus numérotés, consultables par lien protégé par un jeton.
- Relances WhatsApp envoyées uniquement aux responsables ayant donné leur accord.
- Import CSV, export complet et suppression des données de l'école.

## Pages publiques
- [Accueil et tarifs](${baseUrl}/): présentation du service et grille tarifaire.
- [Inscription](${baseUrl}/inscription): création du compte d'une école, soumise à confirmation par e-mail.
- [Connexion](${baseUrl}/connexion): accès à l'espace de l'école.
- [Contact](${baseUrl}/contact): assistance, facturation, données personnelles.
- [Mentions légales](${baseUrl}/mentions-legales): éditeur, hébergeurs, propriété intellectuelle.
- [Conditions générales de vente](${baseUrl}/conditions-generales-de-vente): prix, paiement, remboursement, résiliation.
- [Conditions d'utilisation](${baseUrl}/conditions-utilisation): comptes, rôles, usage, relances WhatsApp.
- [Politique de confidentialité](${baseUrl}/politique-confidentialite): données traitées, durées, sous-traitants, droits.

## Limites à respecter
- Les espaces de gestion (/eleves, /paiements, /abonnement, /admin, etc.) nécessitent un compte : ils ne sont pas publics et ne doivent pas être indexés.
- Les données des élèves concernent des mineurs et ne sont jamais publiées.
- Les liens de reçus sont personnels et ne doivent pas être collectés ni repartagés.
- Les prix et les conditions peuvent évoluer : la date de mise à jour figure sur chaque document légal.

## Contact
- Courriel : ${publisher.email}
- Téléphone : ${publisher.phone}
- Pays : ${publisher.country}
`;

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
