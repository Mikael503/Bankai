import { sumXof } from "./money";

/**
 * Répartit un montant entier en `count` tranches égales.
 * Le reste de la division entière est ajouté à la dernière tranche.
 */
export function generateInstallmentAmounts(totalXof: number, count: number): number[] {
  if (!Number.isInteger(totalXof) || totalXof <= 0) {
    throw new Error("Le montant total doit être un entier positif.");
  }
  if (!Number.isInteger(count) || count < 1 || count > 10) {
    throw new Error("Le nombre de tranches doit être compris entre 1 et 10.");
  }

  const base = Math.floor(totalXof / count);
  const amounts = Array.from({ length: count }, () => base);
  amounts[count - 1] += totalXof - base * count;
  return amounts;
}

/** Dates d'échéance successives, calculées en UTC pour éviter tout décalage local. */
export function generateDueDates(firstDueDate: string, count: number, intervalDays: number): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDueDate)) {
    throw new Error("La première date doit être au format AAAA-MM-JJ.");
  }
  if (!Number.isInteger(count) || count < 1 || count > 10) {
    throw new Error("Le nombre de tranches doit être compris entre 1 et 10.");
  }
  if (!Number.isInteger(intervalDays) || intervalDays < 1) {
    throw new Error("L'intervalle doit être d'au moins un jour.");
  }

  const start = new Date(`${firstDueDate}T00:00:00.000Z`);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start.getTime() + index * intervalDays * 86_400_000);
    return date.toISOString().slice(0, 10);
  });
}

export interface DueLike {
  id: string;
  dueDate: string;
  amountXof: number;
  position: number;
}

/**
 * Imputation des paiements : les échéances les plus anciennes sont soldées en premier.
 * Retourne le montant imputé par échéance (le surplus n'est imputé nulle part).
 */
export function allocatePaymentsToInstallments(
  installments: DueLike[],
  paidTotalXof: number,
): Record<string, number> {
  const ordered = [...installments].sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || a.position - b.position || a.id.localeCompare(b.id),
  );

  const allocated: Record<string, number> = {};
  let remaining = Math.max(0, paidTotalXof);
  for (const installment of ordered) {
    const amount = Math.min(Math.max(0, installment.amountXof), remaining);
    allocated[installment.id] = amount;
    remaining -= amount;
  }
  return allocated;
}

export function remainingByInstallment(
  installments: DueLike[],
  paidTotalXof: number,
): Record<string, number> {
  const allocated = allocatePaymentsToInstallments(installments, paidTotalXof);
  return Object.fromEntries(
    installments.map((installment) => [
      installment.id,
      Math.max(0, installment.amountXof - (allocated[installment.id] ?? 0)),
    ]),
  );
}

export function totalInstallmentsXof(installments: Array<{ amountXof: number }>): number {
  return sumXof(installments.map((item) => item.amountXof));
}
