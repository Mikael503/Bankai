import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { inspectAnnualCheckout, annualPeriod } from "@/lib/v2/annual-checkout";
import { isValidOverrideReason } from "@/lib/v2/annual-validation";
import { confirmPaidInvoice } from "@/lib/v2/payment";
import { createLocalV2Repository } from "@/lib/v2/repository";
import { readAnnualConfig } from "@/lib/v2/annual-pricing";
import type { AnnualInvoice } from "@/lib/v2/types";

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v21-checkout-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const schoolId = "ec938a2e-1ca7-44f0-9333-01855222db57";

// Configuration par défaut (pas de données de démo) - sérialisable en JSON
const fixture: Record<string, unknown> = {
  schools: [{ id: schoolId, subscriptionStatus: "active" }],
  profiles: [],
  academicYears: [],
  classes: [],
  students: [],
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

const invoice = (status: AnnualInvoice["status"]): AnnualInvoice => ({
  id: `00000000-0000-4000-8000-00000000000${status === "due" ? "1" : status === "paid" ? "2" : "3"}`,
  schoolId,
  academicYearLabel: "2026-2027",
  periodStart: "2026-09-01",
  periodEnd: "2027-08-31",
  amountXof: 100_000,
  status,
  gatewayReference: status === "paid" ? "ref-paid" : null,
  paidAt: status === "paid" ? "2026-09-02T08:00:00.000Z" : null,
  createdAt: "2026-09-01T08:00:00.000Z",
  billedStudents: 200,
  unitPriceXof: 500,
  bracketSize: 50,
  prorated: false,
  refundRequestedAt: null,
  refundedAt: null,
});

beforeAll(() => {
  writeFileSync(store, JSON.stringify(fixture), "utf8");
});

describe("sélection de la facture annuelle à payer", () => {
  it("réutilise la facture due de la bonne année scolaire", () => {
    const result = inspectAnnualCheckout([invoice("due")], "2026-2027");
    expect(result.kind).toBe("due");
    expect(result.invoice?.id).toBe(invoice("due").id);
  });

  it("refuse de refaire payer une année déjà soldée", () => {
    const result = inspectAnnualCheckout([invoice("paid")], "2026-2027");
    expect(result.kind).toBe("paid");
  });

  it("ignore une facture annulée et ne touche pas une autre année", () => {
    expect(inspectAnnualCheckout([invoice("cancelled")], "2026-2027").kind).toBe("none");
    expect(inspectAnnualCheckout([invoice("due")], "2025-2026").kind).toBe("none");
  });

  it("décrit une période annuelle de 365 jours", () => {
    expect(annualPeriod("2026-09-01")).toEqual({
      start: "2026-09-01",
      end: "2027-08-31",
      label: "2026-2027",
    });
  });
});

describe("motif d'exception", () => {
  it("impose au moins 10 caractères comme la contrainte SQL", () => {
    expect(isValidOverrideReason("accord")).toBe(false);
    expect(isValidOverrideReason("accord commercial signé")).toBe(true);
  });
});

describe("idempotence du paiement annuel", () => {
  it("ne consomme pas l'événement si la facture n'est pas soldée", async () => {
    await repository.upsertSubscription({
      schoolId,
      academicYearId: null,
      academicYearLabel: "2026-2027",
      status: "trial",
      trialEndsAt: null,
      periodStart: null,
      periodEnd: null,
      billedStudents: 200,
      billedAmountXof: 100_000,
    });
    const created = await repository.createAnnualInvoice({
      schoolId,
      academicYearLabel: "2026-2027",
      periodStart: "2026-09-01",
      periodEnd: "2027-08-31",
      amountXof: 100_000,
      billedStudents: 200,
      unitPriceXof: 500,
      bracketSize: 50,
      prorated: false,
    });
    await repository.setInvoiceGatewayReference(created!.id, "ref-valide");
    const before = (await repository.getV2Snapshot(schoolId)).gatewayEvents.length;
    const subscription = (await repository.getSubscription(schoolId))!;
    const mismatch: AnnualInvoice = { ...created!, gatewayReference: null };

    expect(
      await confirmPaidInvoice(
        repository,
        mismatch,
        subscription,
        "evt-sans-facture",
        readAnnualConfig(),
      ),
    ).toBe(false);
    expect((await repository.getV2Snapshot(schoolId)).gatewayEvents.length).toBe(before);

    const confirmed = await confirmPaidInvoice(
      repository,
      { ...created!, gatewayReference: "ref-valide" },
      subscription,
      "evt-valide",
      readAnnualConfig(),
    );
    expect(confirmed).toBe(true);
    expect((await repository.getV2Snapshot(schoolId)).gatewayEvents.length).toBe(before + 1);
  });
});
