import { describe, expect, it } from "vitest";
import { annualAccess, isRefundEligible } from "@/lib/v2/annual-status";

const settings = {
  trialDays: 30,
  graceDays: 30,
  renewalNoticeDays: 30,
  refundDays: 30,
};

describe("envoi V2.1", () => {
  it("autorise l'envoi en retard mais pas en suspendu", () => {
    expect(
      annualAccess({
        status: "past_due",
        trialEndsAt: null,
        periodEnd: "2026-08-31",
        today: "2026-09-10",
        ...settings,
      }).sendingEnabled,
    ).toBe(true);
    expect(
      annualAccess({
        status: "suspended",
        trialEndsAt: null,
        periodEnd: "2027-08-31",
        today: "2026-09-10",
        ...settings,
      }).sendingEnabled,
    ).toBe(false);
  });
});

describe("annualAccess", () => {
  it("garde l'accès et l'envoi en retard", () => {
    expect(
      annualAccess({
        status: "active",
        trialEndsAt: null,
        periodEnd: "2026-08-31",
        today: "2026-09-15",
        ...settings,
      }),
    ).toEqual({ status: "past_due", readOnly: false, sendingEnabled: true });
  });

  it("passe en à renouveler 30 jours avant la fin", () => {
    expect(
      annualAccess({
        status: "active",
        trialEndsAt: null,
        periodEnd: "2026-08-31",
        today: "2026-08-01",
        ...settings,
      }).status,
    ).toBe("to_renew");
  });

  it("suspend après le délai de grâce et réactive après paiement", () => {
    const suspended = annualAccess({
      status: "active",
      trialEndsAt: null,
      periodEnd: "2026-08-31",
      today: "2026-10-01",
      ...settings,
    });
    expect(suspended).toEqual({ status: "suspended", readOnly: true, sendingEnabled: false });
    expect(
      annualAccess({
        status: "active",
        trialEndsAt: null,
        periodEnd: "2027-08-31",
        today: "2026-10-01",
        ...settings,
      }).sendingEnabled,
    ).toBe(true);
  });
});

describe("isRefundEligible", () => {
  it("accepte le jour 30 et refuse le jour 31", () => {
    expect(
      isRefundEligible({
        paidAt: "2026-09-01T10:00:00.000Z",
        today: "2026-10-01",
        refundDays: 30,
      }),
    ).toBe(true);
    expect(
      isRefundEligible({
        paidAt: "2026-09-01T10:00:00.000Z",
        today: "2026-10-02",
        refundDays: 30,
      }),
    ).toBe(false);
  });
});
