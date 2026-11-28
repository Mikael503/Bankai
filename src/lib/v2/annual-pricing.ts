import type { AnnualBillingSettings, SchoolBillingOverride } from "./types";

export { ANNUAL_DEFAULTS, readAnnualConfig } from "./annual-config";

/** Fusionne le paramétrage plateforme avec l’exception éventuelle d’une école. */
export function resolveAnnualSettings(
  platform: AnnualBillingSettings,
  override: SchoolBillingOverride | null,
): AnnualBillingSettings {
  if (!override) return platform;
  return {
    ...platform,
    pricePerStudentAnnualXof:
      override.pricePerStudentAnnualXof ?? platform.pricePerStudentAnnualXof,
    studentBracketSize: override.studentBracketSize ?? platform.studentBracketSize,
    minimumBracketStudents:
      override.minimumBracketStudents ?? platform.minimumBracketStudents,
  };
}

/**
 * Prix annuel : le plancher facture toujours au moins `minimumBracketStudents`,
 * puis chaque tranche commencée est facturée entièrement.
 */
export function priceForStudents(
  input: Pick<
    AnnualBillingSettings,
    "pricePerStudentAnnualXof" | "studentBracketSize" | "minimumBracketStudents"
  > & { students: number },
): { billedStudents: number; bracketCount: number; amountXof: number } {
  const students = Math.max(0, Math.trunc(input.students));
  const bracketSize = Math.max(1, Math.trunc(input.studentBracketSize));
  const minimum = Math.max(0, Math.trunc(input.minimumBracketStudents));
  const bracketCount = Math.max(
    Math.ceil(students / bracketSize),
    Math.ceil(minimum / bracketSize),
  );
  const billedStudents = bracketCount * bracketSize;
  return {
    billedStudents,
    bracketCount,
    amountXof: billedStudents * Math.max(0, Math.trunc(input.pricePerStudentAnnualXof)),
  };
}

/** Prorata annuel arrondi au multiple de 100 FCFA supérieur. */
export function prorateAnnualAmount(input: {
  annualAmountXof: number;
  daysUsed: number;
  totalDays: number;
  rounding?: number;
}): { amountXof: number; daysUsed: number; totalDays: number } {
  const rounding = input.rounding ?? 100;
  if (input.totalDays <= 0 || rounding <= 0) throw new Error("Période ou arrondi invalide.");
  const daysUsed = Math.min(
    Math.max(1, Math.trunc(input.daysUsed)),
    Math.trunc(input.totalDays),
  );
  const amountXof =
    Math.ceil((input.annualAmountXof * daysUsed) / (input.totalDays * rounding)) * rounding;
  return { amountXof, daysUsed, totalDays: input.totalDays };
}

export function academicYearLabel(startDate: string, endDate: string): string {
  return `${startDate.slice(0, 4)}-${endDate.slice(0, 4)}`;
}

/** Avertissement sans supplément : strictement au-delà du seuil, pas à égalité. */
export function shouldWarnBracketChange(input: {
  billedStudents: number;
  actualStudents: number;
  thresholdPercent: number;
}): boolean {
  return input.actualStudents * 100 > input.billedStudents * (100 + input.thresholdPercent);
}
