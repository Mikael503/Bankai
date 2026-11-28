import { academicYearLabel } from "./annual-pricing";
import type { AnnualInvoice } from "./types";

/** Période annuelle d'une année scolaire, dans le fuseau métier. */
export function annualPeriod(start: string): { start: string; end: string; label: string } {
  const value = new Date(`${start}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + 364);
  const end = value.toISOString().slice(0, 10);
  return { start, end, label: academicYearLabel(start, end) };
}

export type AnnualCheckoutInspection =
  | { kind: "due"; invoice: AnnualInvoice }
  | { kind: "paid"; invoice: AnnualInvoice }
  | { kind: "none"; invoice: null };

/**
 * Choisit la facture à payer pour une année scolaire. Une facture soldée ne
 * doit jamais être réutilisée : il n'y a qu'une facture par école et par année.
 */
export function inspectAnnualCheckout(
  invoices: AnnualInvoice[],
  label: string,
): AnnualCheckoutInspection {
  const existing = invoices.find(
    (item) => item.academicYearLabel === label && item.status !== "cancelled",
  );
  if (!existing) return { kind: "none", invoice: null };
  return existing.status === "paid"
    ? { kind: "paid", invoice: existing }
    : { kind: "due", invoice: existing };
}
