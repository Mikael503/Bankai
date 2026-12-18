import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { prices, productName, publisher } from "@/lib/legal";

const amount = (value: number) => `${value.toLocaleString("fr-FR")} ${prices.currency}`;

export const metadata: Metadata = {
  title: "Conditions générales de vente",
  description:
    "Prix, essai gratuit, paiement, remboursement et résiliation de la licence SchoolHub pour les écoles privées.",
  alternates: { canonical: "/conditions-generales-de-vente" },
};

export default function SalesTermsPage() {
  return (
    <LegalDocument
      title="Conditions générales de vente"
      intro={`Ces conditions régissent la vente de la licence ${productName} à une école privée. Le client est un professionnel de l'éducation : il contracte pour les besoins de son activité et non en qualité de consommateur.`}
      sections={[
        {
          heading: "Objet et acceptation",
          paragraphs: [
            `Les présentes conditions générales de vente encadrent la souscription à ${productName}, service en ligne de suivi des frais de scolarité.`,
            "Toute souscription suppose leur acceptation sans réserve, ainsi que celle des conditions d'utilisation et de la politique de confidentialité. L'acceptation est matérialisée par la case cochée lors de la création du compte.",
            "Les conditions applicables sont celles en vigueur à la date du paiement. Une version datée reste accessible en ligne pendant toute la durée du contrat.",
          ],
        },
        {
          heading: "Description du service vendu",
          items: [
            "Gestion des élèves, des classes et des années scolaires.",
            "Suivi des frais de scolarité, des échéances et des soldes en francs CFA entiers.",
            "Enregistrement des paiements, annulation motivée et édition de reçus numérotés.",
            "Préparation et envoi de relances WhatsApp aux responsables ayant donné leur accord.",
            "Import de listes au format CSV, export et suppression des données de l'école.",
          ],
          paragraphs: [
            "Le service est fourni en mode hébergé. Aucune installation sur les serveurs du client n'est vendue. L'école demeure responsable du contenu qu'elle saisit et de l'usage qu'elle fait des messages envoyés aux familles.",
          ],
        },
        {
          heading: "Essai gratuit",
          paragraphs: [
            `Tout nouveau compte bénéficie d'un essai gratuit de ${prices.trialDays} jours. L'essai commence à la confirmation de l'adresse e-mail du directeur, et non à la création du compte.`,
            "Aucun moyen de paiement n'est demandé au moment de l'inscription et aucune facture n'est émise pendant l'essai.",
            "Pendant l'essai, les relances WhatsApp ne sont pas disponibles : la préparation des messages et la gestion des désinscriptions restent accessibles.",
            "À la fin de l'essai, le compte passe automatiquement en lecture seule : la consultation et l'export restent possibles, les modifications et les envois sont bloqués jusqu'au règlement.",
          ],
        },
        {
          heading: "Prix",
          items: [
            `Licence : ${amount(prices.licenceXof)}, payée une seule fois et ouvrant un droit d'usage permanent sur la version souscrite.`,
            `Maintenance annuelle : ${amount(prices.maintenanceXof)} par an, à partir de la deuxième année, pour les mises à jour, les corrections et l'assistance.`,
            "Les montants sont exprimés en francs CFA (XOF). Aucun paiement en devises étrangères n'est accepté.",
          ],
          paragraphs: [
            "Le montant exact dû figure sur la facture affichée avant la validation du paiement. En cas d'écart entre un montant de présentation commerciale et la facture, la facture fait foi.",
            "L'exploitant peut modifier ses tarifs. Une hausse ne s'applique qu'aux périodes postérieures au préavis de 30 jours notifié par e-mail ; elle ne remet pas en cause une licence déjà payée.",
          ],
        },
        {
          heading: "Commande et paiement",
          paragraphs: [
            "La souscription s'effectue depuis la page « Abonnement » du compte de l'école. Le client est redirigé vers le prestataire de paiement, qui encaisse le montant et confirme la transaction.",
            "La licence n'est réputée payée qu'à la réception de la confirmation du prestataire. Chaque confirmation est enregistrée une seule fois : un double envoi de la part du prestataire ne peut ni doubler la facture ni prolonger deux fois la même période.",
            "Une facture est conservée dans le compte de l'école. Les coordonnées de paiement complètes ne sont jamais stockées par le service.",
          ],
        },
        {
          heading: "Remboursement",
          paragraphs: [
            `Le client peut demander le remboursement de la licence dans les ${prices.refundDays} jours suivant son paiement, directement depuis la page « Abonnement », sans avoir à justifier sa décision.`,
            "Le remboursement est effectué sur le moyen de paiement d'origine, dans un délai dépendant du prestataire de paiement. La demande est enregistrée et horodatée.",
            "Le remboursement met fin au droit d'usage. Le compte repasse en lecture seule et les données restent exportables avant leur suppression.",
            `Passé le délai de ${prices.refundDays} jours, la licence n'est plus remboursable. La maintenance annuelle n'ouvre pas droit à remboursement au prorata.`,
            "Ces modalités remplacent tout droit de rétractation : le client agit en qualité de professionnel pour les besoins de son activité.",
          ],
        },
        {
          heading: "Défaut de paiement et conservation des données",
          paragraphs: [
            `En l'absence de règlement à l'échéance, le compte dispose d'un délai de grâce de 30 jours pendant lequel l'accès complet est maintenu. À l'issue, l'accès est limité à la lecture et à l'export.`,
            `Les données d'une école qui ne règle pas sa licence sont conservées ${prices.dataRetentionDays} jours après la fin de l'essai, puis supprimées définitivement, y compris les élèves, les responsables, les paiements et les journaux d'audit.`,
            "Deux avertissements sont adressés par e-mail avant la suppression. Un paiement reçu avant l'échéance annule la suppression et rétablit immédiatement l'accès complet.",
          ],
        },
        {
          heading: "Disponibilité, maintenance et évolutions",
          paragraphs: [
            "Le service est hébergé chez des prestataires spécialisés. L'exploitant s'efforce d'assurer une disponibilité continue, sans garantie de fonctionnement ininterrompu : des interruptions pour maintenance, mise à jour ou incident d'hébergement peuvent survenir.",
            "Les évolutions du service ne peuvent pas supprimer l'accès aux fonctions essentielles pendant la période payée. Les fonctions expérimentales peuvent être modifiées ou retirées.",
          ],
        },
        {
          heading: "Obligations du client",
          items: [
            "Fournir des informations exactes sur l'école et son directeur.",
            "Ne pas partager les identifiants et signaler toute utilisation non autorisée.",
            "Disposer des autorisations nécessaires pour saisir les données des élèves et de leurs responsables.",
            "Recueillir l'accord des parents avant tout envoi WhatsApp et respecter les demandes de retrait.",
            "Utiliser le service conformément au droit applicable et aux présentes conditions.",
          ],
        },
        {
          heading: "Responsabilité",
          paragraphs: [
            "Le service est un outil de suivi : il ne se substitue ni à la comptabilité de l'école, ni à ses obligations propres envers les familles. L'exploitant ne garantit aucun résultat financier, fiscal ou commercial.",
            "La responsabilité de l'exploitant est limitée aux dommages directs et prévisibles prouvés, dans la limite des sommes effectivement versées par le client au cours des douze derniers mois. Les dommages indirects, pertes d'exploitation et pertes de données résultant d'un défaut d'export sont exclus.",
            "Ces limitations ne s'appliquent pas en cas de faute lourde, de dol ou d'atteinte à l'intégrité physique des personnes.",
          ],
        },
        {
          heading: "Résiliation et fermeture du compte",
          paragraphs: [
            "Le client peut renoncer au renouvellement de la maintenance en le notifiant au plus tard 30 jours avant l'échéance annuelle. La licence déjà payée reste acquise.",
            `La fermeture définitive du compte s'effectue sur demande à ${publisher.email}. Elle entraîne la suppression des données de l'école, précédée d'un export proposé au client.`,
            "L'exploitant peut suspendre un compte en cas d'impayé, de manquement grave aux conditions d'utilisation ou d'usage portant atteinte à des tiers, après information du client sauf urgence caractérisée.",
          ],
        },
        {
          heading: "Propriété intellectuelle et données",
          paragraphs: [
            "La licence concède un droit d'usage personnel, non exclusif et non transférable du service, pour les besoins internes de l'école cliente. Elle n'emporte aucune cession du code source ni de la marque.",
            "L'école conserve la propriété de ses données. Elle en est responsable de traitement ; l'exploitant agit comme sous-traitant pour les héberger et les traiter selon ses instructions, dans les conditions de la politique de confidentialité.",
          ],
        },
        {
          heading: "Droit applicable et litiges",
          paragraphs: [
            `Les présentes conditions sont soumises au droit béninois. Elles sont rédigées en français ; toute traduction n'aurait qu'une valeur informative.`,
            `En cas de désaccord, les parties s'efforcent de trouver une solution amiable dans un délai de 30 jours à compter de la notification écrite du litige. À défaut, le litige est porté devant les tribunaux compétents de ${publisher.jurisdictionCity}.`,
            `Contact pour toute question relative à une commande : ${publisher.email} — ${publisher.phone}.`,
          ],
        },
      ]}
    />
  );
}
