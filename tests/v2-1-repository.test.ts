import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createLocalV2Repository, normalizeAuditUserId } from "@/lib/v2/repository";

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v21-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const schoolId = "ec938a2e-1ca7-44f0-9333-01855222db57";
const userId = "22222222-2222-4222-8222-222222222222";

// Configuration par défaut (pas de données de démo) - sérialisable en JSON
const fixture: Record<string, unknown> = {
  schools: [{ id: schoolId, subscriptionStatus: "active" }],
  profiles: [],
  academicYears: [],
  classes: [],
  students: [
    { id: "eleve-1", schoolId, firstName: "Awa", lastName: "Dossou", classId: null, status: "active" },
    { id: "eleve-2", schoolId, firstName: "Kofi", lastName: "Kpanou", classId: null, status: "active" },
    { id: "eleve-3", schoolId, firstName: "Marie", lastName: "Sossou", classId: null, status: "inactive" },
  ],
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

const invoiceInput = {
  schoolId,
  academicYearLabel: "2026-2027",
  periodStart: "2026-09-01",
  periodEnd: "2027-08-31",
  amountXof: 75_000,
  billedStudents: 150,
  unitPriceXof: 500,
  bracketSize: 50,
  prorated: false,
};

beforeAll(() => {
  writeFileSync(store, JSON.stringify(fixture), "utf8");
});

describe("appendAudit", () => {
  it("mappe l'utilisateur système sur NULL au lieu de la chaîne 'system'", () => {
    expect(normalizeAuditUserId("system")).toBeNull();
  });

  it("conserve un identifiant utilisateur réel", () => {
    expect(normalizeAuditUserId(userId)).toBe(userId);
  });
});

describe("repository annuel V2.1", () => {
  it("lit les paramètres annuels par défaut", async () => {
    const settings = await repository.getAnnualBillingSettings();
    expect(settings.pricePerStudentAnnualXof).toBe(500);
    expect(settings.studentBracketSize).toBe(50);
    expect(settings.minimumBracketStudents).toBe(150);
  });

  it("ne crée qu'une facture par école et année scolaire", async () => {
    const first = await repository.createAnnualInvoice(invoiceInput);
    const second = await repository.createAnnualInvoice(invoiceInput);
    expect(second?.id).toBe(first?.id);
    expect(second?.amountXof).toBe(75_000);
  });

  it("trace une exception avec son motif et son auteur", async () => {
    await repository.setSchoolBillingOverride({
      schoolId,
      pricePerStudentAnnualXof: 400,
      studentBracketSize: null,
      minimumBracketStudents: null,
      reason: "Convention pluriannuelle signée le 12/01/2026.",
      userId,
    });
    const override = await repository.getSchoolBillingOverride(schoolId);
    expect(override?.reason).toContain("Convention pluriannuelle");
    expect(override?.createdBy).toBe(userId);
  });

  it("enregistre une alerte de tranche une seule fois", async () => {
    const subscription = await repository.upsertSubscription({
      schoolId,
      academicYearId: null,
      academicYearLabel: "2026-2027",
      status: "active",
      trialEndsAt: null,
      periodStart: "2026-09-01",
      periodEnd: "2027-08-31",
      billedStudents: 150,
      billedAmountXof: 75_000,
    });
    const input = {
      schoolId,
      subscriptionId: subscription.id,
      academicYearLabel: "2026-2027",
      kind: "bracket_exceeded" as const,
      billedStudents: 150,
      actualStudents: 181,
    };
    expect(await repository.recordBillingAlert(input)).toBe(true);
    expect(await repository.recordBillingAlert(input)).toBe(false);
  });

  it("compte uniquement les élèves actifs de l'école", async () => {
    expect(await repository.countActiveStudents(schoolId)).toBe(2);
  });

  it("expose l'abonnement et la facture enregistrés", async () => {
    await repository.upsertSubscription({
      schoolId,
      academicYearId: null,
      academicYearLabel: "2026-2027",
      status: "active",
      trialEndsAt: null,
      periodStart: "2026-09-01",
      periodEnd: "2027-08-31",
      billedStudents: 150,
      billedAmountXof: 75_000,
    });
    await repository.createAnnualInvoice(invoiceInput);
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.subscription?.billedStudents).toBe(150);
    expect(snapshot.subscription?.billedAmountXof).toBe(75_000);
    expect(snapshot.annualInvoices?.[0]?.amountXof).toBe(75_000);
  });
});
