import { daysBetween, LICENCE_DEFAULTS } from "./licence";
import type { TrialEmailType } from "./types";

export interface TrialEmailInput {
  today: string;
  trialEndsAt: string | null;
  licencePaidAt?: string | null;
  sent: TrialEmailType[];
}

/**
 * E-mails d'essai dus à une date donnée. Fonction pure : la même entrée
 * produit la même sortie, ce qui rend le traitement planifié idempotent
 * lorsqu'il est combiné au journal `email_log` (unique école + type).
 */
export function dueTrialEmails(input: TrialEmailInput): TrialEmailType[] {
  if (!input.trialEndsAt) return [];
  if (input.licencePaidAt) return [];

  const sent = new Set(input.sent);
  const daysUntilEnd = daysBetween(input.today, input.trialEndsAt);
  const daysSinceEnd = daysBetween(input.trialEndsAt, input.today);

  const due: TrialEmailType[] = [];
  const add = (type: TrialEmailType) => {
    if (!sent.has(type)) due.push(type);
  };

  // Bienvenue : juste après la confirmation, tant que l'essai est en cours.
  if (daysSinceEnd < LICENCE_DEFAULTS.warningThirtyDay) add("welcome");

  if (daysUntilEnd <= LICENCE_DEFAULTS.reminderSevenDays && daysUntilEnd >= 1) {
    add("trial_reminder_7");
  }
  if (daysUntilEnd === LICENCE_DEFAULTS.reminderOneDay) add("trial_reminder_1");
  if (daysSinceEnd >= 0) add("trial_ended");
  if (daysSinceEnd >= LICENCE_DEFAULTS.warningThirtyDay) add("deletion_warning_30");
  if (daysSinceEnd >= LICENCE_DEFAULTS.deletionWarningDay) add("deletion_warning_7");

  return due;
}
