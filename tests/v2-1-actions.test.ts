import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Session } from "@/lib/types";
import type { V2Repository } from "@/lib/v2/types";

const shared = vi.hoisted(() => ({
  session: { current: null as Session | null },
  repository: { current: null as V2Repository | null },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repository")>("@/lib/repository");
  return {
    ...actual,
    getRepository: () => ({ getSession: async () => shared.session.current }),
  };
});
vi.mock("@/lib/v2/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/v2/repository")>("@/lib/v2/repository");
  return {
    ...actual,
    getV2Repository: () => shared.repository.current,
  };
});

const { createLocalV2Repository } = await import("@/lib/v2/repository");
const { submitV2Action } = await import("@/lib/server/v2-actions");

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v21-actions-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const schoolId = "ec938a2e-1ca7-44f0-9333-01855222db57";
const adminId = "22222222-2222-4222-8222-222222222222";
const directorId = "11111111-1111-4111-8111-111111111111";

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

const adminSession: Session = {
  userId: adminId,
  email: "admin@example.test",
  fullName: "Administration",
  role: "platform_admin",
  schoolId: null,
};
const directorSession: Session = {
  userId: directorId,
  email: "directeur@example.test",
  fullName: "Direction",
  role: "director",
  schoolId,
};

beforeAll(() => {
  writeFileSync(store, JSON.stringify(fixture), "utf8");
  shared.repository.current = repository as never;
});

describe("actions annuelles V2.1", () => {
  it("refuse les exceptions par effectif historiques", async () => {
    shared.session.current = adminSession;
    const result = await submitV2Action({
      type: "setSchoolBillingOverride",
      schoolId,
      pricePerStudentAnnualXof: 400,
      studentBracketSize: null,
      minimumBracketStudents: null,
      reason: "accord commercial signé",
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("historique");
    expect(await repository.getSchoolBillingOverride(schoolId)).toBeNull();
  });

  it("refuse les paramètres annuels par effectif historiques", async () => {
    shared.session.current = adminSession;
    const before = await repository.getAnnualBillingSettings();
    const result = await submitV2Action({
      type: "setAnnualBillingSettings",
      input: {
        pricePerStudentAnnualXof: 400,
        studentBracketSize: 50,
        minimumBracketStudents: 150,
        bracketChangeThresholdPercent: 20,
        trialDays: 30,
        refundDays: 30,
        graceDays: 30,
        renewalNoticeDays: 30,
      },
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("historique");
    expect(await repository.getAnnualBillingSettings()).toEqual(before);
  });

  it("ne relance pas de checkout quand la licence et la maintenance sont à jour", async () => {
    shared.session.current = directorSession;
    await repository.setLicencePaid({
      schoolId,
      paidAt: "2026-11-01",
      maintenanceDueAt: "2027-11-01",
    });

    const result = await submitV2Action({ type: "startCheckout" });
    expect(result.ok).toBe(true);
    expect(result.url).toBeUndefined();
    expect(result.notice).toContain("à jour");

    const after = await repository.getV2Snapshot(schoolId);
    expect(after.school.licencePaidAt).toBe("2026-11-01");
  });

  it("facture la licence de 100 000 FCFA quand elle n'est pas réglée", async () => {
    shared.session.current = directorSession;
    await repository.setLicencePaid({
      schoolId,
      paidAt: null as unknown as string,
      maintenanceDueAt: null as unknown as string,
    });

    const result = await submitV2Action({ type: "startCheckout" });
    expect(result.ok).toBe(true);
    const snapshot = await repository.getV2Snapshot(schoolId);
    const licence = snapshot.annualInvoices?.find(
      (invoice) => invoice.invoiceKind === "licence",
    );
    expect(licence?.amountXof).toBe(100_000);
  });
});
