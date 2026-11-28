import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createLocalV2Repository, normalizeAuditUserId } from "@/lib/v2/repository";

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v21-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const fixture = readFileSync("src/demo/demo-seed.json", "utf8").replace(/^\uFEFF/, "");
const schoolId = "ec938a2e-1ca7-44f0-9333-01855222db57";
const userId = "22222222-2222-4222-8222-222222222222";
const repository = createLocalV2Repository();

const invoiceInput = {
  schoolId,
  academicYearLabel: "2026-2027",
  periodStart: "2026-09-01",
  periodEnd: "2027-08-31",
  amountXof: 67_500,
  billedStudents: 150,
  unitPriceXof: 450,
  bracketSize: 50,
  prorated: false,
};

beforeAll(() => {
  writeFileSync(store, fixture, "utf8");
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
    expect(settings.pricePerStudentAnnualXof).toBe(450);
    expect(settings.studentBracketSize).toBe(50);
    expect(settings.minimumBracketStudents).toBe(150);
  });

  it("ne crée qu'une facture par école et année scolaire", async () => {
    const first = await repository.createAnnualInvoice(invoiceInput);
    const second = await repository.createAnnualInvoice(invoiceInput);
    expect(second?.id).toBe(first?.id);
    expect(second?.amountXof).toBe(67_500);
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
      billedAmountXof: 67_500,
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

  it("expose l'effectif fictif de l'école de démonstration V2.1", async () => {
    expect(await repository.countActiveStudents("11111111-1111-4111-8111-111111111111")).toBe(152);
  });

  it("expose la facture annuelle figée de la démo", async () => {
    const snapshot = await repository.getV2Snapshot("11111111-1111-4111-8111-111111111111");
    expect(snapshot.subscription?.billedStudents).toBe(200);
    expect(snapshot.subscription?.billedAmountXof).toBe(90_000);
    expect(snapshot.annualInvoices?.[0]?.amountXof).toBe(90_000);
  });
});
