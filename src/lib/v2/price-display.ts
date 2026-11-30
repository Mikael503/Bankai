import { priceForStudents } from "./annual-pricing";
import type { AnnualBillingSettings } from "./types";

type PricingSettings = Pick<
  AnnualBillingSettings,
  "pricePerStudentAnnualXof" | "studentBracketSize" | "minimumBracketStudents"
>;

export interface PriceView {
  billedStudents: number;
  amountXof: number;
  tranche: string;
  perMonthXof: number;
}

/**
 * Mise en forme du calculateur public : réutilise `priceForStudents`
 * sans redéfinir la règle de prix.
 */
export function priceView(students: number, settings: PricingSettings): PriceView {
  const result = priceForStudents({ students, ...settings });
  const bracketSize = Math.max(1, Math.trunc(settings.studentBracketSize));
  const minimum = Math.max(0, Math.trunc(settings.minimumBracketStudents));
  const tranche =
    result.billedStudents <= minimum
      ? `jusqu'à ${result.billedStudents} élèves`
      : `${result.billedStudents - bracketSize + 1} à ${result.billedStudents} élèves`;
  const perMonthXof = Math.round(result.amountXof / 9 / 100) * 100;
  return { ...result, tranche, perMonthXof };
}
