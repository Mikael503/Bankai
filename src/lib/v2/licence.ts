/**
 * Règles pures de la licence : montants, essai de 30 jours, jalons de
 * conservation et dates calculées en jours civils.
 */

export const LICENCE_DEFAULTS = {
  licenceXof: 100_000,
  maintenanceXof: 30_000,
  maintenancePeriodMonths: 12,
  trialDays: 30,
  refundDays: 30,
  dataRetentionDays: 60,
  deletionMarkDay: 46,
  deletionWarningDay: 53,
  warningThirtyDay: 30,
  reminderSevenDays: 7,
  reminderOneDay: 1,
} as const;

import type { PricePlan } from "./types";

const MS_PER_DAY = 86_400_000;

/** Date civile `YYYY-MM-DD` décalée de `days` jours. */
export function addDays(date: string, days: number): string {
  const value = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + Math.trunc(days));
  return value.toISOString().slice(0, 10);
}

/** Nombre de jours civils entre deux dates (positif si `to` est après `from`). */
export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from.slice(0, 10)}T00:00:00.000Z`);
  const end = Date.parse(`${to.slice(0, 10)}T00:00:00.000Z`);
  return Math.round((end - start) / MS_PER_DAY);
}

/** L'essai démarre à la confirmation de l'e-mail, jamais à la création du compte. */
export function trialEndsAtFromConfirmation(
  confirmedAt: string,
  trialDays: number = LICENCE_DEFAULTS.trialDays,
): string {
  return addDays(confirmedAt.slice(0, 10), Math.max(0, Math.trunc(trialDays)));
}

/** Échéance de maintenance : un an après le paiement de la licence. */
export function maintenanceDueAtFromPayment(
  paidAt: string,
  months: number = LICENCE_DEFAULTS.maintenancePeriodMonths,
): string {
  const value = new Date(`${paidAt.slice(0, 10)}T00:00:00.000Z`);
  const targetMonth = new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + Math.max(1, Math.trunc(months)), 1),
  );
  const lastDay = new Date(
    Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  targetMonth.setUTCDate(Math.min(value.getUTCDate(), lastDay));
  return targetMonth.toISOString().slice(0, 10);
}

export interface LicenceMilestones {
  trialEndsAt: string;
  day30: string;
  day46: string;
  day53: string;
  day60: string;
}

/** Jalons du calendrier de conservation, calculés depuis la fin de l'essai. */
export function licenceMilestones(
  trialEndsAt: string,
  retentionDays: number = LICENCE_DEFAULTS.dataRetentionDays,
): LicenceMilestones {
  return {
    trialEndsAt: trialEndsAt.slice(0, 10),
    day30: addDays(trialEndsAt, LICENCE_DEFAULTS.warningThirtyDay),
    day46: addDays(trialEndsAt, LICENCE_DEFAULTS.deletionMarkDay),
    day53: addDays(trialEndsAt, LICENCE_DEFAULTS.deletionWarningDay),
    day60: addDays(trialEndsAt, Math.max(0, Math.trunc(retentionDays))),
  };
}

export type TrialStage =
  | "not_started"
  | "in_trial"
  | "paid"
  | "read_only"
  | "deletion_marked"
  | "purge_due";

/**
 * Position d'une école dans son essai, en jours civils.
 * `trialEndsAt` NULL signifie que la confirmation n'a pas encore eu lieu.
 */
export function trialStage(input: {
  trialEndsAt: string | null;
  today: string;
  licencePaidAt?: string | null;
  retentionDays?: number;
}): TrialStage {
  if (!input.trialEndsAt) return "not_started";
  if (input.licencePaidAt) return "paid";
  const elapsed = daysBetween(input.trialEndsAt, input.today);
  if (elapsed < 0) return "in_trial";
  const retention = Math.max(
    0,
    Math.trunc(input.retentionDays ?? LICENCE_DEFAULTS.dataRetentionDays),
  );
  if (elapsed >= retention) return "purge_due";
  if (elapsed >= LICENCE_DEFAULTS.deletionMarkDay) return "deletion_marked";
  return "read_only";
}

/** Vrai lorsque l'école a payé sa licence : elle ne doit jamais être purgée. */
export function hasPaidLicence(licencePaidAt: string | null | undefined): boolean {
  return Boolean(licencePaidAt);
}

/** Plan par défaut, utilisé tant qu'aucune version n'est enregistrée. */
export function defaultPricePlan(): PricePlan {
  return {
    id: "default-licence-v1",
    code: "licence",
    version: 1,
    licenceXof: LICENCE_DEFAULTS.licenceXof,
    maintenanceXof: LICENCE_DEFAULTS.maintenanceXof,
    maintenancePeriodMonths: LICENCE_DEFAULTS.maintenancePeriodMonths,
    effectiveFrom: "2026-01-01",
    retiredAt: null,
  };
}
