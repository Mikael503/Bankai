import type { AnnualBillingSettings } from "./types";

export const ANNUAL_DEFAULTS: AnnualBillingSettings = {
  pricePerStudentAnnualXof: 450,
  studentBracketSize: 50,
  minimumBracketStudents: 150,
  bracketChangeThresholdPercent: 20,
  trialDays: 30,
  refundDays: 30,
  graceDays: 30,
  renewalNoticeDays: 30,
};

function intEnv(value: string | undefined, fallback: number): number {
  const parsed = Number(value ?? "");
  if (value === undefined || value.trim() === "") return fallback;
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

/** Lecture centralisée des paramètres V2.1, sans exposer de secret au client. */
export function readAnnualConfig(
  env: Record<string, string | undefined> = process.env,
): AnnualBillingSettings {
  return {
    pricePerStudentAnnualXof:
      intEnv(env.TARIF_PAR_ELEVE_ANNUEL_XOF, ANNUAL_DEFAULTS.pricePerStudentAnnualXof) ||
      ANNUAL_DEFAULTS.pricePerStudentAnnualXof,
    studentBracketSize:
      intEnv(env.TAILLE_TRANCHE_ELEVES, ANNUAL_DEFAULTS.studentBracketSize) ||
      ANNUAL_DEFAULTS.studentBracketSize,
    minimumBracketStudents: intEnv(
      env.TRANCHE_MINIMALE_ELEVES,
      ANNUAL_DEFAULTS.minimumBracketStudents,
    ),
    bracketChangeThresholdPercent:
      intEnv(
        env.SEUIL_CHANGEMENT_TRANCHE_POURCENT,
        ANNUAL_DEFAULTS.bracketChangeThresholdPercent,
      ) || ANNUAL_DEFAULTS.bracketChangeThresholdPercent,
    trialDays: intEnv(env.DUREE_ESSAI_JOURS, ANNUAL_DEFAULTS.trialDays) || ANNUAL_DEFAULTS.trialDays,
    refundDays:
      intEnv(env.DELAI_REMBOURSEMENT_JOURS, ANNUAL_DEFAULTS.refundDays) ||
      ANNUAL_DEFAULTS.refundDays,
    graceDays: intEnv(env.DELAI_GRACE_JOURS, ANNUAL_DEFAULTS.graceDays) || ANNUAL_DEFAULTS.graceDays,
    renewalNoticeDays:
      intEnv(env.JOURS_AVANT_FIN_POUR_RENOUVELLEMENT, ANNUAL_DEFAULTS.renewalNoticeDays) ||
      ANNUAL_DEFAULTS.renewalNoticeDays,
  };
}
