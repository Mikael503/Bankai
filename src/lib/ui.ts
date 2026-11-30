import type { BalanceStatus } from "@/lib/domain/balance";
import type { PaymentMethod } from "@/lib/types";

export { formatXof } from "@/lib/domain/money";
export { formatFrenchDate, formatFrenchDateTime } from "@/lib/domain/dates";
export { reminderLabel } from "@/lib/domain/reminders";

export function statusClass(status: BalanceStatus): string {
  if (status === "Soldé") return "bg-paid-bg text-paid-fg";
  if (status === "À jour") return "bg-current-bg text-current-fg";
  if (status === "Partiel") return "bg-partial-bg text-partial-fg";
  return "bg-late-bg text-late-fg";
}

export function paymentMethodLabel(method: PaymentMethod): string {
  if (method === "cash") return "Espèces";
  if (method === "mobile_money") return "Mobile money";
  return "Autre";
}
