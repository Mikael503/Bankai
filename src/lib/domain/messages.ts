import type { SchoolSettings, TemplateKey } from "@/lib/types";
import { formatAmountValue } from "./money";
import { formatFrenchDate } from "./dates";

export const DEFAULT_TEMPLATES: Record<TemplateKey, string> = {
  before_due:
    "Bonjour {parent}, rappel de l'école {ecole} : la tranche de {montant} FCFA pour {eleve} ({classe}) est due le {echeance}. Merci.",
  due_day:
    "Bonjour {parent}, la tranche de {montant} FCFA pour {eleve} ({classe}) est due aujourd'hui à l'école {ecole}. Merci.",
  late: "Bonjour {parent}, sauf erreur de notre part, il reste {montant} FCFA à régler pour {eleve} ({classe}) à l'école {ecole}. Merci de passer régulariser ou de nous contacter.",
  receipt:
    "École {ecole} : paiement de {montant} FCFA reçu le {date} pour {eleve}. Solde restant : {solde} FCFA. Votre reçu : {lien}. Merci.",
};

export const DEFAULT_REMINDER_RULES = {
  daysBefore: 3,
  dueDay: true,
  repeatEveryDays: 7,
  maxLateReminders: 3,
};

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  reminderRules: DEFAULT_REMINDER_RULES,
  templates: DEFAULT_TEMPLATES,
};

export interface MessageVariables {
  parent: string;
  eleve: string;
  classe: string;
  montant: number;
  echeance: string;
  ecole: string;
  date: string;
  solde: number;
  /** Lien public du reçu, vide pour les autres modèles. */
  lien?: string;
}

export function renderMessage(template: string, variables: MessageVariables): string {
  const values: Record<string, string> = {
    parent: variables.parent,
    eleve: variables.eleve,
    classe: variables.classe,
    montant: formatAmountValue(variables.montant),
    echeance: formatFrenchDate(variables.echeance),
    ecole: variables.ecole,
    date: formatFrenchDate(variables.date),
    solde: formatAmountValue(Math.max(0, variables.solde)),
    lien: variables.lien ?? "",
  };

  return template.replace(/\{(parent|eleve|classe|montant|echeance|ecole|date|solde|lien)\}/g, (_, key: string) => {
    return values[key] ?? "";
  });
}

export function validateTemplate(template: string): string | null {
  if (!template.trim()) return "Le modèle de message ne peut pas être vide.";
  if (/\{\s*\w+\s*\}/.test(template.replace(/\{(parent|eleve|classe|montant|echeance|ecole|date|solde|lien)\}/g, ""))) {
    return "Le modèle contient une variable inconnue.";
  }
  if (/(menace|tribunal|huissier|avocat|sanction|promotion|publicité)/i.test(template)) {
    return "Le message doit rester transactionnel, poli et factuel.";
  }
  return null;
}
