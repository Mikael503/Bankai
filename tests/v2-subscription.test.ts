import { describe, expect, it } from "vitest";
import { advanceSubscription, applyInvoicePaid, nextBillingPeriod } from "@/lib/v2/subscription";

describe("abonnements V2", () => {
  it("passe en actif au premier paiement", () => {
    expect(applyInvoicePaid(
      { subscriptionStatus: "trial", trialEndsAt: null },
      { periodEnd: "2026-12-31" },
    )).toMatchObject({ subscriptionStatus: "active", periodEnd: "2026-12-31" });
  });

  it("maintient l'envoi pendant l'essai", () => {
    expect(advanceSubscription(
      { subscriptionStatus: "trial", trialEndsAt: "2026-12-31" },
      "2026-11-25",
      7,
    )).toEqual({ status: "trial", readOnly: false, sendingEnabled: true });
  });

  it("passe en retard sans envoi pendant le délai de grâce", () => {
    expect(advanceSubscription(
      { subscriptionStatus: "active", trialEndsAt: "2026-11-18" },
      "2026-11-22",
      7,
    )).toEqual({ status: "past_due", readOnly: false, sendingEnabled: false });
  });

  it("suspend après le délai de grâce", () => {
    expect(advanceSubscription(
      { subscriptionStatus: "past_due", trialEndsAt: "2026-11-10" },
      "2026-11-18",
      7,
    )).toEqual({ status: "suspended", readOnly: true, sendingEnabled: false });
  });

  it("garde un compte suspendu en lecture seule", () => {
    expect(advanceSubscription(
      { subscriptionStatus: "suspended", trialEndsAt: "2027-01-01" },
      "2026-11-25",
      7,
    )).toEqual({ status: "suspended", readOnly: true, sendingEnabled: false });
  });

  it("calcule une période d'un mois sans dépasser la fin de mois", () => {
    expect(nextBillingPeriod("2026-01-31")).toEqual({
      periodStart: "2026-01-31",
      periodEnd: "2026-02-28",
    });
  });
});
