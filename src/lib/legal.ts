/**
 * Informations légales de la plateforme, en un seul endroit.
 *
 * Les valeurs entre crochets doivent être remplacées par l'exploitant avant
 * toute mise en ligne : elles sont volontairement visibles pour ne jamais
 * publier une mention légale incomplète sans s'en apercevoir.
 */

export const LEGAL_UPDATED_AT = "12 décembre 2026";

export const productName = "SchoolHub";

export const publisher = {
  /** Nom et prénom(s) de l'entrepreneur individuel. */
  legalName: "[À COMPLÉTER : nom et prénom(s) de l'exploitant]",
  tradeName: productName,
  legalForm: "Entrepreneur individuel (micro-entreprise)",
  address: "[À COMPLÉTER : adresse de l'établissement]",
  city: "[À COMPLÉTER : ville]",
  country: "Bénin",
  ifu: "[À COMPLÉTER : numéro d'identification fiscale (IFU)]",
  rccm: "[À COMPLÉTER : numéro RCCM, si immatriculé]",
  phone: "[À COMPLÉTER : numéro de téléphone]",
  email: "[À COMPLÉTER : adresse e-mail de contact]",
  /** Ville dont les tribunaux sont compétents en cas de litige. */
  jurisdictionCity: "[À COMPLÉTER : ville du siège]",
} as const;

export const hosting = [
  {
    role: "Hébergement de l'application web",
    name: "Vercel Inc.",
    address: "440 N Barranca Ave #4133, Covina, CA 91723",
    country: "États-Unis",
  },
  {
    role: "Base de données et authentification",
    name: "Supabase Inc.",
    address: "[À COMPLÉTER : adresse de Supabase Inc.]",
    country: "États-Unis",
  },
] as const;

export const processors = [
  {
    name: "Vercel Inc.",
    purpose: "Hébergement de l'application et diffusion des pages",
    location: "États-Unis",
  },
  {
    name: "Supabase Inc.",
    purpose: "Base de données PostgreSQL, authentification et stockage des sessions",
    location: "États-Unis (région du projet à préciser)",
  },
  {
    name: "Brevo (Sendinblue SAS)",
    purpose: "Envoi des e-mails de service (bienvenue, rappels d'essai, avertissements)",
    location: "France",
  },
  {
    name: "Meta Platforms (WhatsApp Business)",
    purpose: "Acheminement des messages WhatsApp, uniquement si l'école active les relances",
    location: "Irlande et États-Unis",
  },
  {
    name: "[À COMPLÉTER : prestataire de paiement]",
    purpose: "Encaissement de la licence et de la maintenance",
    location: "[À COMPLÉTER : pays]",
  },
] as const;

export const prices = {
  licenceXof: 100_000,
  maintenanceXof: 30_000,
  currency: "FCFA",
  trialDays: 30,
  refundDays: 30,
  dataRetentionDays: 60,
} as const;

/** Durées de conservation affichées dans la politique de confidentialité. */
export const retention = {
  activeAccount:
    "Pendant toute la durée de la relation contractuelle, puis 60 jours après la fin de l'essai ou de la licence.",
  students:
    "Tant que l'école est active, puis suppression définitive 60 jours après la fin de l'essai non converti.",
  messages: "90 jours pour les messages, événements de livraison et événements de passerelle.",
  consents: "24 mois après le dernier événement de consentement ou de retrait.",
  audit: "Conservés avec les données de l'école et supprimés en même temps qu'elles.",
  receipts:
    "Conservés tant que le compte de l'école existe : ils constituent la trace comptable des paiements reçus.",
} as const;

/** Route et libellé de chaque document légal, utilisés par le pied de page. */
export const legalLinks = [
  { href: "/mentions-legales", label: "Mentions légales" },
  { href: "/conditions-generales-de-vente", label: "Conditions de vente" },
  { href: "/conditions-utilisation", label: "Conditions d'utilisation" },
  { href: "/politique-confidentialite", label: "Confidentialité" },
  { href: "/contact", label: "Contact" },
] as const;
