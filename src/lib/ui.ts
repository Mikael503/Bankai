import type { BalanceStatus } from "@/lib/domain/balance";
import type { PaymentMethod } from "@/lib/types";

export { formatXof } from "@/lib/domain/money";
export { formatFrenchDate, formatFrenchDateTime } from "@/lib/domain/dates";
export { reminderLabel } from "@/lib/domain/reminders";

export function statusClass(status: BalanceStatus): string {
  if (status === "Soldé") return "bg-emerald-100 text-emerald-800";
  if (status === "À jour") return "bg-sky-100 text-sky-800";
  if (status === "Partiel") return "bg-amber-100 text-amber-900";
  return "bg-red-100 text-red-800";
}

export function paymentMethodLabel(method: PaymentMethod): string {
  if (method === "cash") return "Espèces";
  if (method === "mobile_money") return "Mobile money";
  return "Autre";
}
