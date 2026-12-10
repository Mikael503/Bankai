import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { priceForStudents, readAnnualConfig, shouldWarnBracketChange } from "@/lib/v2/annual-pricing";
import { annualAccess, isRefundEligible } from "@/lib/v2/annual-status";
import { runAnnualSubscriptionCycle } from "@/lib/v2/annual-lifecycle";
import { readV2Config } from "@/lib/v2/config";
import { confirmPaidInvoice } from "@/lib/v2/payment";
import { createLocalV2Repository } from "@/lib/v2/repository";
import { buildPreview } from "@/lib/v2/scheduler";
import { evaluateSending } from "@/lib/v2/sending-policy";
import type { SubscriptionStatus } from "@/lib/types";
import type { V2Snapshot } from "@/lib/v2/types";
import { makeSnapshot, TODAY } from "./helpers";

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v21-cycle-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const schoolId = "11111111-1111-4111-8111-111111111111";

// Configuration par défaut (pas de données de démo) - sérialisable en JSON
const fixture: Record<string, unknown> = {
  schools: [{ id: schoolId, subscriptionStatus: "active" }],
  profiles: [],
  academicYears: [],
  classes: [],
  students: Array.from({ length: 130 }, (_, index) => ({
    id: `eleve-${index + 1}`,
    schoolId,
    firstName: "Élève",
    lastName: `${index + 1}`,
    classId: null,
    status: "active",
  })),
  guardians: [],
  feeItems: [],
  installments: [],
  adjustments: [],
  payments: [],
  reminders: [],
  auditLog: [],
  messagingSettings: [],
  templates: [],
  outbox: [],
  messageEvents: [],
  inboundMessages: [],
  consentEvents: [],
  invoices: [],
  gatewayEvents: [],
  platformSettings: { globalSendingEnabled: false, messageRateXof: 0 },
  pricePlans: [],
  pricePlan: { id: "p1", code: "licence", version: 1, licenceXof: 0, maintenanceXof: 0, maintenancePeriodMonths: 12, effectiveFrom: "2026-11-29", retiredAt: null },
  billingOverrides: [],
  subscriptions: [],
  annualInvoices: [],
  billingAlerts: [],
  emailLog: [],
};

const repository = createLocalV2Repository();
writeFileSync(store, JSON.stringify(fixture), "utf8");
const settings = readAnnualConfig();
const cycleNow = new Date("2026-11-28T07:00:00.000Z");

function v2Snapshot(status: SubscriptionStatus, periodEnd: string | null): V2Snapshot {
  const base = makeSnapshot();
  return {
    ...base,
    school: { ...base.school, subscriptionStatus: status },
    messagingSettings: {
      schoolId: base.school.id,
      autoEnabled: true,
      sendHour: 8,
      quietHoursStart: 20,
      quietHoursEnd: 7,
      dailyCap: 20,
      monthlyCap: 100,
    },
    templates: [{
      id: "template-1",
      schoolId: base.school.id,
      ruleKey: "late",
      providerTemplateName: "late_fr_v1",
      language: "fr",
      variables: [],
      approvalStatus: "approved",
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    outbox: [],
    messageEvents: [],
    inboundMessages: [],
    consentEvents: [{
      id: "consent-1",
      schoolId: base.school.id,
      guardianId: "guardian-1",
      action: "granted",
      source: "form",
      recordedBy: "director-1",
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    invoices: [],
    gatewayEvents: [],
    platformSettings: { globalSendingEnabled: true, messageRateXof: 100, graceDays: 30 },
    annualSettings: settings,
    subscription: {
      id: "subscription-1",
      schoolId: base.school.id,
      academicYearId: null,
      academicYearLabel: "2026-2027",
      status,
      trialEndsAt: null,
      periodStart: null,
      periodEnd,
      billedStudents: 150,
      billedAmountXof: 75_000,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  };
}

beforeAll(() => {
  writeFileSync(store, JSON.stringify(fixture), "utf8");
});

describe("envoi annuel V2.1", () => {
  const config = readV2Config({
    PRODUCTION_SENDING: "true",
    ALLOWED_TEST_NUMBERS: "+2290196123456",
  });

  it("envoie en retard et coupe l'envoi en suspension", () => {
    const late = v2Snapshot("past_due", "2026-11-15");
    const suspended = v2Snapshot("suspended", "2027-08-31");
    const candidateLate = buildPreview(late, TODAY, config)[0].candidate;
    const candidateSuspended = buildPreview(suspended, TODAY, config)[0].candidate;

    expect(evaluateSending(late, candidateLate, TODAY, config)).toEqual({ ok: true });
    expect(evaluateSending(suspended, candidateSuspended, TODAY, config)).toMatchObject({
      ok: false,
      code: "subscription_inactive",
    });
  });
});

describe("cycle quotidien annuel V2.1", () => {
  it("dérive le statut, alerte sur la tranche et ne duplique pas la facture", async () => {
    await repository.upsertSubscription({
      schoolId,
      academicYearId: "33333333-3333-4333-8333-333333333333",
      academicYearLabel: "2025-2026",
      status: "active",
      trialEndsAt: null,
      periodStart: "2025-11-19",
      periodEnd: "2026-11-18",
      billedStudents: 100,
      billedAmountXof: 45_000,
    });

    const first = await runAnnualSubscriptionCycle(repository, settings, cycleNow);
    expect(first.statusesUpdated).toBeGreaterThanOrEqual(1);
    expect(first.alertsCreated).toBeGreaterThanOrEqual(1);

    const subscription = await repository.getSubscription(schoolId);
    expect(subscription?.status).toBe("past_due");

    const snapshot = await repository.getV2Snapshot(schoolId);
    const expectedPrice = priceForStudents({ students: 130, ...settings });
    expect(snapshot.annualInvoices).toHaveLength(1);
    expect(snapshot.annualInvoices?.[0]?.amountXof).toBe(expectedPrice.amountXof);

    const second = await runAnnualSubscriptionCycle(repository, settings, cycleNow);
    expect(second.statusesUpdated).toBe(0);
    expect(second.alertsCreated).toBe(0);
    expect((await repository.getV2Snapshot(schoolId)).annualInvoices).toHaveLength(1);
  });
});

describe("parcours annuel complet", () => {
  const timing = {
    trialDays: 30,
    graceDays: 30,
    renewalNoticeDays: 30,
    refundDays: 30,
  };

  it("couvre essai → renouvellement → retard → suspension → réactivation", () => {
    const base = { ...timing, trialEndsAt: null };
    expect(annualAccess({ ...base, status: "trial", trialEndsAt: "2026-09-30", periodEnd: null, today: "2026-09-01" }).status).toBe("trial");
    expect(annualAccess({ ...base, status: "active", periodEnd: "2026-08-31", today: "2026-08-01" }).status).toBe("to_renew");
    expect(annualAccess({ ...base, status: "active", periodEnd: "2026-08-31", today: "2026-09-10" }).status).toBe("past_due");
    expect(annualAccess({ ...base, status: "active", periodEnd: "2026-08-31", today: "2026-10-01" }).status).toBe("suspended");
    expect(annualAccess({ ...base, status: "active", periodEnd: "2027-08-31", today: "2026-10-02" }).sendingEnabled).toBe(true);
  });

  it("fige le prix et n'accorde pas de supplément en cours d'année", () => {
    const frozen = {
      pricePerStudentAnnualXof: 500,
      studentBracketSize: 50,
      minimumBracketStudents: 150,
    };
    const invoicePrice = priceForStudents({ students: 151, ...frozen });
    expect(invoicePrice.amountXof).toBe(100_000);
    expect(shouldWarnBracketChange({
      billedStudents: invoicePrice.billedStudents,
      actualStudents: 300,
      thresholdPercent: 20,
    })).toBe(true);
  });

  it("n'autorise le remboursement que dans les 30 jours", () => {
    expect(isRefundEligible({ paidAt: "2026-09-01T08:00:00.000Z", today: "2026-10-01", refundDays: 30 })).toBe(true);
    expect(isRefundEligible({ paidAt: "2026-09-01T08:00:00.000Z", today: "2026-10-03", refundDays: 30 })).toBe(false);
  });

  it("réactive immédiatement après paiement et rejoue sans effet", async () => {
    await repository.upsertSubscription({
      schoolId,
      academicYearId: null,
      academicYearLabel: "2028-2029",
      status: "suspended",
      trialEndsAt: null,
      periodStart: "2028-09-01",
      periodEnd: "2029-08-31",
      billedStudents: 150,
      billedAmountXof: 75_000,
    });
    const invoice = await repository.createAnnualInvoice({
      schoolId,
      academicYearLabel: "2028-2029",
      periodStart: "2028-09-01",
      periodEnd: "2029-08-31",
      amountXof: 75_000,
      billedStudents: 150,
      unitPriceXof: 500,
      bracketSize: 50,
      prorated: false,
    });
    expect(invoice).not.toBeNull();
    await repository.setInvoiceGatewayReference(invoice!.id, "ref-webhook-v21");
    const paidInvoice = { ...invoice!, gatewayReference: "ref-webhook-v21" };
    const subscription = (await repository.getSubscription(schoolId))!;

    expect(await confirmPaidInvoice(repository, paidInvoice, subscription, "evt-v21-1", settings)).toBe(true);
    expect(await confirmPaidInvoice(repository, paidInvoice, subscription, "evt-v21-1", settings)).toBe(false);
    expect((await repository.getSubscription(schoolId))?.status).toBe("active");
    const current = await repository.getV2Snapshot(schoolId);
    expect(current.annualInvoices?.find((item) => item.id === invoice!.id)?.status).toBe("paid");
    expect(current.school.subscriptionStatus).toBe("active");
  });
});
