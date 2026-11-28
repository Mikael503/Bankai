import type { V21SubscriptionStatus } from "./types";

const MS_PER_DAY = 86_400_000;

function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from.slice(0, 10)}T00:00:00.000Z`);
  const end = Date.parse(`${to.slice(0, 10)}T00:00:00.000Z`);
  return Math.round((end - start) / MS_PER_DAY);
}

/** Statut dérivé de la date civile, avec accès complet même en retard. */
export function annualAccess(input: {
  status: V21SubscriptionStatus;
  trialEndsAt: string | null;
  periodEnd: string | null;
  today: string;
  trialDays: number;
  graceDays: number;
  renewalNoticeDays: number;
}): { status: V21SubscriptionStatus; readOnly: boolean; sendingEnabled: boolean } {
  if (input.status === "suspended") {
    return { status: "suspended", readOnly: true, sendingEnabled: false };
  }

  let referenceEnd = input.periodEnd;
  if (input.status === "trial") {
    const end = input.trialEndsAt ?? input.periodEnd;
    if (!end || daysBetween(input.today, end) >= 0) {
      return { status: "trial", readOnly: false, sendingEnabled: true };
    }
    referenceEnd = end;
  }

  if (!referenceEnd) {
    return { status: input.status, readOnly: false, sendingEnabled: true };
  }

  const overdueDays = -daysBetween(input.today, referenceEnd);
  if (overdueDays > input.graceDays) {
    return { status: "suspended", readOnly: true, sendingEnabled: false };
  }
  if (overdueDays > 0) {
    return { status: "past_due", readOnly: false, sendingEnabled: true };
  }
  if (-overdueDays <= input.renewalNoticeDays) {
    return { status: "to_renew", readOnly: false, sendingEnabled: true };
  }
  return { status: "active", readOnly: false, sendingEnabled: true };
}

/** Demande de remboursement possible jusqu'au jour `refundDays` inclus. */
export function isRefundEligible(input: {
  paidAt: string;
  today: string;
  refundDays: number;
}): boolean {
  const elapsed = daysBetween(input.paidAt, input.today);
  return elapsed >= 0 && elapsed <= input.refundDays;
}
