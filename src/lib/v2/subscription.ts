import type { SubscriptionStatus } from "@/lib/types";

export interface SubscriptionState {
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: string | null;
}

export interface SubscriptionAccess {
  status: SubscriptionStatus;
  readOnly: boolean;
  sendingEnabled: boolean;
}

/** Un paiement confirmé remet le compte en actif et prolonge la période. */
export function applyInvoicePaid(
  school: SubscriptionState,
  invoice: { periodEnd: string },
): { subscriptionStatus: "active"; periodEnd: string } {
  return { subscriptionStatus: "active", periodEnd: invoice.periodEnd };
}

/** Détermine l'accès en fonction de l'échéance et du délai de grâce. */
export function advanceSubscription(
  school: SubscriptionState,
  today: string,
  graceDays: number,
): SubscriptionAccess {
  if (school.subscriptionStatus === "suspended") {
    return { status: "suspended", readOnly: true, sendingEnabled: false };
  }

  const end = school.trialEndsAt;
  if (end && today > end) {
    const overdueDays = Math.round((Date.parse(today) - Date.parse(end)) / 86_400_000);
    if (overdueDays >= graceDays) {
      return { status: "suspended", readOnly: true, sendingEnabled: false };
    }
    return { status: "past_due", readOnly: false, sendingEnabled: false };
  }

  return {
    status: school.subscriptionStatus,
    readOnly: false,
    sendingEnabled: school.subscriptionStatus === "active" || school.subscriptionStatus === "trial",
  };
}

/** Ajoute un mois civil en bornant au dernier jour du mois cible. */
export function nextBillingPeriod(periodStart: string): { periodStart: string; periodEnd: string } {
  const start = new Date(`${periodStart}T00:00:00.000Z`);
  const targetMonth = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const lastDay = new Date(
    Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  targetMonth.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  return {
    periodStart,
    periodEnd: targetMonth.toISOString().slice(0, 10),
  };
}
