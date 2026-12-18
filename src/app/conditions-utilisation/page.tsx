import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { productName, publisher } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Conditions d'utilisation",
  description:
    "Règles d'accès et d'usage de SchoolHub : comptes, rôles, données des élèves, relances WhatsApp et reçus partagés.",
  alternates: { canonical: "/conditions-utilisation" },
};

export default function TermsPage() {
  return (
    <LegalDocument
      title="Conditions d'utilisation"
      intro={`${productName} est réservé aux écoles privées et à leurs collaborateurs habilités. En créant un compte ou en vous connectant, vous acceptez les règles ci-dessous.`}
      sections={[
        {
          heading: "Objet",
          paragraphs: [
            `${productName} est une application web de suivi des frais de scolarité. Elle permet de gérer les élèves, les classes, les échéances, les paiements, les reçus et les relances destinées aux responsables.`,
            "Les conditions générales de vente encadrent les prix, le paiement et le remboursement. Les présentes conditions encadrent l'accès et l'usage du service.",
          ],
        },
        {
          heading: "Compte, école et rôles",
          paragraphs: [
            "Un compte est rattaché à une seule école. Une adresse e-mail ne peut servir qu'à une école et un numéro WhatsApp ne peut être déclaré que par une seule école.",
            "L'adresse e-mail doit être confirmée avant l'ouverture de l'essai. L'essai de 30 jours démarre à cette confirmation.",
          ],
          items: [
            "Directeur : accès complet, gestion des réglages, des utilisateurs et de l'abonnement.",
            "Secrétariat : saisie des élèves, des paiements et des relances, sans accès à la facturation.",
            "Administration de la plateforme : accès technique réservé à l'exploitant, pour l'assistance et le contrôle des coûts.",
          ],
        },
        {
          heading: "Sécurité des identifiants",
          paragraphs: [
            "Le mot de passe est personnel. Il ne doit être ni partagé, ni inscrit dans un document accessible à des tiers. Chaque utilisateur dispose de son propre compte afin que les actions restent traçables.",
            "En cas de perte ou de suspicion d'usage frauduleux, utilisez la réinitialisation du mot de passe depuis l'écran de connexion, puis prévenez le directeur de l'école.",
          ],
        },
        {
          heading: "Usage autorisé et interdit",
          paragraphs: [
            "Le service doit être utilisé pour la gestion scolaire de l'école titulaire du compte, dans le respect du droit applicable.",
          ],
          items: [
            "Interdit : revendre, sous-louer ou mettre à disposition l'accès à une autre école.",
            "Interdit : extraire massivement les données pour alimenter un service concurrent.",
            "Interdit : tenter d'accéder aux données d'une autre école ou de contourner le cloisonnement.",
            "Interdit : saisir des données illicites, injurieuses ou sans lien avec le suivi scolaire.",
            "Interdit : automatiser des envois de messages en dehors des fonctions prévues par le service.",
          ],
        },
        {
          heading: "Données des élèves et des responsables",
          paragraphs: [
            "L'école est responsable des données qu'elle saisit, y compris des données concernant des mineurs. Elle garantit disposer d'une base légale pour les collecter et les conserver.",
            "Chaque école ne voit que ses propres données. Le cloisonnement est assuré au niveau de la base de données et non seulement de l'interface.",
            "L'école s'engage à ne saisir que les informations utiles au suivi des frais et à supprimer les données devenues inutiles, notamment en fin d'année scolaire.",
          ],
        },
        {
          heading: "Relances WhatsApp",
          paragraphs: [
            "Les relances sont envoyées automatiquement aux numéros de téléphone valides enregistrés par l'école, sans accord préalable du parent. Un responsable peut s'y opposer à tout moment en répondant STOP, ARRET ou DESABONNER, ou en demandant sa désinscription à l'école. La désinscription est enregistrée avec sa date et bloque tous les envois suivants ; l'école peut la réactiver si le parent le demande. L'école reste responsable du contenu des messages qu'elle valide.",
            "Le parent peut se désinscrire à tout moment. La désinscription est enregistrée avec sa date et bloque les envois suivants. L'école reste responsable du contenu des messages qu'elle valide.",
            "Pendant l'essai gratuit, les envois WhatsApp ne sont pas disponibles. Après souscription, des plafonds quotidiens et mensuels par école s'appliquent afin de maîtriser les coûts et d'éviter les envois en masse.",
            "Le coût d'acheminement des messages peut être refacturé selon les tarifs affichés dans le compte de l'école.",
          ],
        },
        {
          heading: "Reçus et liens partagés",
          paragraphs: [
            "Chaque paiement enregistré peut produire un reçu accessible par un lien public protégé par un jeton. Toute personne disposant du lien peut consulter le reçu : l'école doit donc le transmettre uniquement au responsable concerné.",
            "Un reçu ne peut pas être supprimé. Une erreur de paiement s'annule avec un motif, et la trace de l'annulation est conservée dans le journal d'audit de l'école.",
          ],
        },
        {
          heading: "Disponibilité, évolutions et assistance",
          paragraphs: [
            "Le service est fourni en l'état, avec un objectif de disponibilité continue. Des interruptions techniques peuvent survenir ; l'école conserve la possibilité d'exporter ses données à tout moment.",
            "Les évolutions peuvent modifier l'apparence et l'organisation des écrans sans réduire les fonctions essentielles pendant une période payée. Les fonctions présentées comme expérimentales peuvent évoluer ou disparaître.",
            `L'assistance est joignable à ${publisher.email}. Elle répond aux questions d'utilisation et aux incidents bloquants.`,
          ],
        },
        {
          heading: "Suspension et sanctions",
          paragraphs: [
            "L'exploitant peut suspendre un compte en cas d'impayé, de manquement grave aux présentes conditions ou d'usage compromettant la sécurité du service ou les droits de tiers.",
            "Sauf urgence, la suspension est précédée d'une information par e-mail permettant à l'école de régulariser. Une suspension pour impayé laisse l'export des données accessible.",
          ],
        },
        {
          heading: "Propriété intellectuelle",
          paragraphs: [
            "Le service, son interface, ses textes et ses modèles de messages demeurent la propriété de l'exploitant. L'école bénéficie d'un droit d'usage non exclusif pendant la durée de sa licence.",
            "Les données saisies par l'école restent sa propriété. L'exploitant ne les utilise que pour fournir le service, produire les états demandés et assurer l'assistance.",
          ],
        },
        {
          heading: "Données personnelles",
          paragraphs: [
            "Les traitements réalisés par l'exploitant sont décrits dans la politique de confidentialité : finalités, bases juridiques, destinataires, transferts et durées de conservation.",
            "Pour exercer un droit ou signaler un incident de sécurité : voir la rubrique « Vos droits » de la politique de confidentialité.",
          ],
        },
        {
          heading: "Droit applicable",
          paragraphs: [
            `Les présentes conditions sont soumises au droit béninois. En cas de désaccord, les parties recherchent une solution amiable avant toute action contentieuse devant les tribunaux compétents de ${publisher.jurisdictionCity}.`,
            "L'exploitant peut modifier ces conditions pour tenir compte d'une évolution du service ou du droit applicable. La version en vigueur est datée en tête de page ; une modification substantielle est notifiée par e-mail avant son entrée en application.",
          ],
        },
      ]}
    />
  );
}
