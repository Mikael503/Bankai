import { dateInTimeZone } from "./dates";
import { sumXof } from "./money";

export type BalanceStatus = "Soldé" | "À jour" | "Partiel" | "En retard";

export interface BalanceInput {
  installments: Array<{ amountXof: number; dueDate: string }>;
  adjustments: Array<{ amountXof: number }>;
  payments: Array<{ amountXof: number; status: string }>;
}

export interface BalanceResult {
  totalDueXof: number;
  paidTotalXof: number;
  balanceXof: number;
  overdueXof: number;
  status: BalanceStatus;
}

/** Calculateurs financiers purs : aucune dépendance à la base de données. */
export function computeBalance(
  input: BalanceInput,
  today: Date = new Date(),
  timeZone = "Africa/Porto-Novo",
): BalanceResult {
  const totalDueXof =
    sumXof(input.installments.map((item) => item.amountXof)) +
    sumXof(input.adjustments.map((item) => item.amountXof));

  const paidTotalXof = sumXof(
    input.payments.filter((payment) => payment.status === "valid").map((payment) => payment.amountXof),
  );

  const balanceXof = totalDueXof - paidTotalXof;
  const todayString = dateInTimeZone(today, timeZone);
  const overdueDueXof = sumXof(
    input.installments
      .filter((installment) => installment.dueDate < todayString)
      .map((installment) => installment.amountXof),
  );
  const overdueXof = Math.max(0, overdueDueXof - paidTotalXof);

  let status: BalanceStatus;
  if (balanceXof <= 0) status = "Soldé";
  else if (overdueXof === 0) status = "À jour";
  else if (paidTotalXof > 0) status = "Partiel";
  else status = "En retard";

  return { totalDueXof, paidTotalXof, balanceXof, overdueXof, status };
}
