import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { hosting, prices, productName, publisher } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Mentions légales",
  description:
    "Éditeur, hébergeurs et informations d'identification de SchoolHub, service de suivi des frais de scolarité pour les écoles privées du Bénin.",
  alternates: { canonical: "/mentions-legales" },
};

export default function LegalNoticePage() {
  return (
    <LegalDocument
      title="Mentions légales"
      intro={`${productName} est un service en ligne payant destiné aux écoles privées. Cette page identifie l'exploitant du service, l'hébergeur de l'application et le responsable de la publication.`}
      sections={[
        {
          heading: "Éditeur du service",
          items: [
            `Nom commercial : ${publisher.tradeName}`,
            `Exploitant : ${publisher.legalName}`,
            `Forme juridique : ${publisher.legalForm}`,
            `Domicile professionnel : ${publisher.address}, ${publisher.city}, ${publisher.country}`,
            `Identifiant fiscal unique (IFU) : ${publisher.ifu}`,
            `Registre du commerce (RCCM) : ${publisher.rccm}`,
            `Téléphone : ${publisher.phone}`,
            `Courriel : ${publisher.email}`,
          ],
          paragraphs: [
            "L'exploitant exerce en son nom propre. Il est seul responsable du contenu publié sur le service et de la bonne exécution des prestations vendues.",
          ],
        },
        {
          heading: "Responsable de la publication",
          paragraphs: [
            `${publisher.legalName} assure la direction de la publication. Toute question relative au contenu du service, à une erreur factuelle ou à une demande de retrait doit être adressée à ${publisher.email}.`,
          ],
        },
        {
          heading: "Hébergement",
          items: hosting.map(
            (host) => `${host.role} : ${host.name}, ${host.address}, ${host.country}.`,
          ),
          paragraphs: [
            "Ces prestataires n'interviennent pas sur le contenu éditorial du service. Ils hébergent l'infrastructure technique et traitent les données pour le compte de l'exploitant, dans les conditions décrites dans la politique de confidentialité.",
          ],
        },
        {
          heading: "Objet du service",
          paragraphs: [
            `${productName} permet à une école privée de tenir la liste de ses élèves et de leurs responsables, de suivre les frais de scolarité, d'enregistrer les paiements, d'éditer des reçus et de préparer des relances WhatsApp.`,
            `Le service est vendu sous la forme d'une licence unique de ${prices.licenceXof.toLocaleString("fr-FR")} ${prices.currency}, complétée par une maintenance annuelle de ${prices.maintenanceXof.toLocaleString("fr-FR")} ${prices.currency} à partir de la deuxième année. L'essai gratuit dure ${prices.trialDays} jours.`,
            "Les conditions de vente et les conditions d'utilisation détaillent les engagements réciproques. Elles sont accessibles depuis le pied de page de chaque écran.",
          ],
        },
        {
          heading: "Propriété intellectuelle",
          paragraphs: [
            "Le code source, l'interface, les textes, les modèles de messages et les éléments graphiques du service sont protégés par le droit d'auteur. Toute reproduction, adaptation ou revente, totale ou partielle, sans autorisation écrite de l'exploitant est interdite.",
            "Les écoles clientes restent propriétaires des données qu'elles saisissent : listes d'élèves, coordonnées des responsables, montants et justificatifs. L'exploitant ne dispose sur ces données que des droits nécessaires à l'exécution du service.",
          ],
        },
        {
          heading: "Données personnelles et cookies",
          paragraphs: [
            "Le service traite des données personnelles, dont des données concernant des mineurs saisies par les écoles. Les finalités, les bases juridiques, les destinataires, les durées de conservation et les modalités d'exercice des droits sont décrits dans la politique de confidentialité.",
            "Le service n'utilise aucun traceur publicitaire ni outil de mesure d'audience. Seuls deux cookies strictement nécessaires à la session sont déposés : ils ne requièrent donc pas de consentement préalable.",
          ],
        },
        {
          heading: "Liens et services tiers",
          paragraphs: [
            "Les liens vers WhatsApp ouverts depuis le service mènent vers un service exploité par Meta Platforms. L'exploitant n'a aucun contrôle sur le contenu, la disponibilité ou les pratiques de confidentialité de ce service.",
            "Les paiements sont encaissés par un prestataire de paiement distinct. Les conditions de ce prestataire s'appliquent à la transaction.",
          ],
        },
        {
          heading: "Signalement et contact",
          paragraphs: [
            `Pour signaler un contenu illicite, une atteinte à un droit ou un dysfonctionnement : ${publisher.email} ou ${publisher.phone}.`,
            "Les demandes relatives aux données personnelles suivent la procédure décrite dans la politique de confidentialité et reçoivent une réponse dans un délai de 30 jours.",
          ],
        },
        {
          heading: "Droit applicable",
          paragraphs: [
            `Le service est édité depuis le ${publisher.country}. Les relations avec les écoles clientes sont soumises au droit béninois, sous réserve des règles impératives applicables.`,
            `En cas de désaccord, les parties recherchent d'abord une solution amiable. À défaut d'accord dans un délai de 30 jours, le litige relève des tribunaux compétents de ${publisher.jurisdictionCity}.`,
          ],
        },
      ]}
    />
  );
}
