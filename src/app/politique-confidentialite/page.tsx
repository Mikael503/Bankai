import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { parentAccess, processors, productName, publisher, retention } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  description:
    "Quelles données SchoolHub traite, pourquoi, pendant combien de temps, chez quels prestataires, et comment exercer vos droits.",
  alternates: { canonical: "/politique-confidentialite" },
};

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Politique de confidentialité"
      intro={`Cette politique décrit les données traitées par ${productName}, les raisons de leur traitement, les personnes qui y ont accès et les moyens de reprendre la main. Elle couvre aussi les données des élèves, qui sont des mineurs et méritent une protection renforcée.`}
      sections={[
        {
          heading: "Qui est responsable",
          paragraphs: [
            `L'exploitant de ${productName}, ${publisher.legalName}, ${publisher.address}, ${publisher.city}, ${publisher.country}, est responsable des traitements liés à la création et à la gestion des comptes, à la facturation, aux e-mails de service et à la sécurité du service. Contact : ${publisher.email}.`,
            "Pour les données des élèves et de leurs responsables, le responsable du traitement est l'école cliente : c'est elle qui décide quelles données collecter et pourquoi. L'exploitant agit alors comme sous-traitant, sur instruction de l'école et uniquement pour fournir le service.",
            "Cette répartition a une conséquence pratique : un parent qui souhaite consulter, corriger ou supprimer les données de son enfant doit d'abord s'adresser à l'école. Si la demande est adressée à l'exploitant, elle est transmise à l'école concernée.",
          ],
        },
        {
          heading: "Données traitées",
          items: [
            "Compte et école : nom de l'école, ville, nom du directeur, adresse e-mail, mot de passe (conservé sous forme chiffrée par le service d'authentification), numéro WhatsApp déclaré, rôle de chaque utilisateur.",
            "Élèves : nom, prénom, classe, année scolaire, statut, échéances et montants dus en francs CFA.",
            "Responsables : nom, numéro de téléphone, qualité (principal ou secondaire), date et état de la désinscription WhatsApp, date de retrait éventuel.",
            "Paiements : montant, date, mode, référence, motif d'annulation, reçus numérotés et journal d'audit des opérations.",
            "Messages : contenu des relances préparées ou envoyées, statut de livraison, événements retournés par le prestataire WhatsApp.",
            "Technique : journaux d'erreurs et de sécurité, adresse IP et horodatage des tentatives d'inscription et de connexion, dans la limite nécessaire à la prévention des abus.",
          ],
          paragraphs: [
            "Aucune donnée bancaire complète n'est stockée : les paiements sont saisis par le prestataire de paiement, qui renvoie une référence de transaction.",
            "Le service ne collecte ni donnée de santé, ni donnée biométrique, ni donnée de localisation continue.",
          ],
        },
        {
          heading: "Espace parent",
          paragraphs: [
            `Sur la page publique /parent, un responsable peut consulter les soldes, les échéances, les paiements et les reçus de ses enfants. L'accès ne s'ouvre qu'avec un code de ${parentAccess.codeLength} caractères remis par l'école : il n'y a ni mot de passe, ni création de compte.`,
            "L'école génère, régénère ou révoque ce code depuis la fiche de l'élève. Le code est conservé uniquement sous forme hachée avec un sel ; il n'est affiché qu'une fois au moment de sa création et n'est jamais envoyé par la file de messages automatique.",
            "La page est en lecture seule : aucun paiement en ligne, aucune modification et aucun accès aux notes. Un même numéro peut suivre plusieurs enfants de la même école ; un même numéro présent dans deux écoles reçoit un code par école.",
            `La session repose sur un cookie signé, limité à cette page, valable ${parentAccess.sessionDays} jours et supprimé à la déconnexion. La révocation d'un code met fin à l'accès dès la requête suivante.`,
          ],
        },
        {
          heading: "Pourquoi ces données sont traitées",
          items: [
            "Exécuter le contrat : créer le compte, gérer l'école, calculer les soldes, éditer les reçus, envoyer les e-mails de service et permettre l'export ou la suppression des données.",
            "Respecter une obligation légale : conserver les traces de facturation et répondre aux demandes des autorités compétentes.",
            "Intérêt légitime : sécuriser le service, prévenir la fraude et les inscriptions abusives, mesurer les coûts d'envoi et améliorer la fiabilité.",
            "Exécution du service et intérêt légitime : envoyer les relances et les reçus WhatsApp aux numéros fournis par l'école. Le parent peut s'y opposer à tout moment en répondant STOP ou en demandant sa désinscription à l'école ; aucun message ne lui est plus envoyé ensuite.",
          ],
          paragraphs: [
            "Aucune donnée n'est utilisée pour de la publicité, du profilage commercial ou de la revente à des tiers. Le service n'envoie pas de newsletter.",
          ],
        },
        {
          heading: "Données des mineurs",
          paragraphs: [
            "Les informations relatives aux élèves concernent des mineurs. Elles sont limitées à ce qui est nécessaire au suivi des frais de scolarité : identité, classe, montants et coordonnées du responsable.",
            "Ces données ne sont jamais publiées, jamais incluses dans les e-mails de service et jamais utilisées à des fins de communication commerciale.",
            "L'école s'assure qu'elle peut légalement collecter ces informations et qu'elle a informé les responsables. L'exploitant applique les mêmes garanties techniques à ces données qu'au reste du service : cloisonnement par école et accès limité aux comptes habilités.",
          ],
        },
        {
          heading: "Qui accède aux données",
          items: [
            ...processors.map(
              (processor) => `${processor.name} — ${processor.purpose} — ${processor.location}.`,
            ),
            "Au sein du service, l'accès est limité aux comptes rattachés à l'école. L'administration technique de la plateforme dispose d'un accès réservé à l'assistance et au contrôle des coûts d'envoi ; elle n'utilise pas les données à d'autres fins.",
          ],
        },
        {
          heading: "Transferts hors du Bénin",
          paragraphs: [
            "L'application est hébergée aux États-Unis et la base de données également. Les e-mails de service transitent par un prestataire établi en France. Les messages WhatsApp sont acheminés par Meta Platforms, depuis l'Irlande et les États-Unis.",
            "Ces transferts sont nécessaires au fonctionnement du service. Ils s'appuient sur les engagements contractuels de ces prestataires en matière de protection des données, et sont limités aux informations strictement nécessaires à chaque opération.",
            "Les écoles sont informées de ces transferts avant la souscription. Une école qui ne peut pas les accepter ne doit pas ouvrir de compte.",
          ],
        },
        {
          heading: "Durées de conservation",
          items: [
            `Compte et données de l'école : ${retention.activeAccount}`,
            `Élèves et responsables : ${retention.students}`,
            `Messages et événements : ${retention.messages}`,
            `Désinscriptions et événements WhatsApp : ${retention.consents}`,
            `Journal d'audit : ${retention.audit}`,
            `Reçus : ${retention.receipts}`,
            `Accès parent : ${retention.parentAccess}`,
          ],
          paragraphs: [
            "La purge des messages, événements et désinscriptions expirés s'exécute automatiquement chaque jour. La suppression d'une école efface les élèves, les responsables, les paiements, les reçus et le journal d'audit dans la même opération.",
          ],
        },
        {
          heading: "Cookies et traceurs",
          paragraphs: [
            "Le service dépose deux cookies strictement nécessaires à la session : un jeton d'accès et un jeton de rafraîchissement, tous deux inaccessibles au JavaScript de la page, limités au site et transmis uniquement en HTTPS en production. Ils disparaissent à la déconnexion.",
            `L'espace parent dépose en plus un cookie de session signé, limité au chemin /parent, valable ${parentAccess.sessionDays} jours et supprimé à la déconnexion. Aucun autre cookie n'est créé par cette page.`,
            "Aucun cookie publicitaire, aucun outil de mesure d'audience et aucun script tiers n'est chargé dans les pages. Les polices de caractères sont intégrées au site et ne provoquent aucune requête vers un service externe.",
            "Ces traceurs étant indispensables au fonctionnement demandé par l'utilisateur, ils ne nécessitent pas de consentement préalable. Aucun bandeau n'est donc affiché.",
          ],
        },
        {
          heading: "Sécurité",
          items: [
            "Cloisonnement par école appliqué au niveau de la base de données, et non seulement dans l'interface.",
            "Mots de passe gérés par le service d'authentification : ils ne sont jamais stockés en clair par l'application.",
            "Cookies de session protégés contre la lecture par les scripts et contre l'envoi hors du site.",
            "Journalisation sans données sensibles : les numéros de téléphone, les corps de message et les secrets sont masqués avant écriture.",
            "Limitation du nombre de tentatives d'inscription et de connexion pour freiner les abus.",
            "Reçus publics accessibles uniquement par un jeton non devinable.",
            "Codes d'accès parent conservés sous forme hachée avec un sel, comparés à temps constant et jamais journalisés ; verrouillage temporaire après cinq essais et limitation de débit par adresse IP et par numéro.",
          ],
        },
        {
          heading: "Vos droits",
          paragraphs: [
            "Toute personne concernée peut demander l'accès à ses données, leur rectification, leur effacement, la limitation d'un traitement, s'opposer à un traitement fondé sur l'intérêt légitime, ou retirer un consentement. Les relances WhatsApp peuvent être refusées à tout moment (réponse STOP ou demande à l'école). Les données fournies peuvent être exportées dans un format lisible.",
            "Directeurs et secrétariats disposent de l'export et de la suppression depuis l'application. Les parents s'adressent à leur école. À défaut de réponse satisfaisante, une demande peut être envoyée à l'exploitant.",
            `Les demandes sont traitées dans un délai de 30 jours. Contact : ${publisher.email}. Une pièce d'identité peut être demandée en cas de doute raisonnable sur l'identité du demandeur.`,
            "En cas de désaccord persistant, une réclamation peut être adressée à l'Autorité de protection des données personnelles du Bénin (APDP).",
          ],
        },
        {
          heading: "Modifications",
          paragraphs: [
            "Cette politique peut évoluer avec le service ou la réglementation. La date de mise à jour figure en tête de page. Toute modification substantielle est notifiée par e-mail aux directeurs avant son entrée en application.",
            "Les versions antérieures peuvent être demandées à l'adresse de contact.",
          ],
        },
        {
          heading: "Contact",
          paragraphs: [
            `Pour toute question relative à cette politique : ${publisher.email} — ${publisher.phone}.`,
            `Adresse postale : ${publisher.address}, ${publisher.city}, ${publisher.country}.`,
          ],
        },
      ]}
    />
  );
}
