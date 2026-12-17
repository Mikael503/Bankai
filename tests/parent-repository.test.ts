import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { normalizeBeninPhone } from "@/lib/domain/phone";
import { createLocalV2Repository } from "@/lib/v2/repository";

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-parent-repo-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const SCHOOL_A = "11111111-1111-4111-8111-111111111111";
const SCHOOL_B = "33333333-3333-4333-8333-333333333333";
const PHONE_A = "+2290196123456";
const PHONE_OTHER = "+2290197000011";

function fixture(): Record<string, unknown> {
  return {
    schools: [
      {
        id: SCHOOL_A,
        name: "École Espoir",
        phone: "01 96 00 00 00",
        city: "Cotonou",
        subscriptionStatus: "active",
        trialEndsAt: null,
        settings: { reminderRules: {}, templates: {} },
        createdAt: "2026-09-01T00:00:00.000Z",
      },
      {
        id: SCHOOL_B,
        name: "Collège Horizon",
        phone: "",
        city: "Porto-Novo",
        subscriptionStatus: "active",
        trialEndsAt: null,
        settings: { reminderRules: {}, templates: {} },
        createdAt: "2026-09-01T00:00:00.000Z",
      },
    ],
    profiles: [],
    academicYears: [
      {
        id: "year-a",
        schoolId: SCHOOL_A,
        label: "2026-2027",
        startDate: "2026-09-01",
        endDate: "2027-07-31",
        isCurrent: true,
      },
      {
        id: "year-b",
        schoolId: SCHOOL_B,
        label: "2026-2027",
        startDate: "2026-09-01",
        endDate: "2027-07-31",
        isCurrent: true,
      },
    ],
    classes: [
      { id: "class-a", schoolId: SCHOOL_A, academicYearId: "year-a", name: "CM2" },
      { id: "class-b", schoolId: SCHOOL_B, academicYearId: "year-b", name: "6e" },
    ],
    students: [
      { id: "student-a1", schoolId: SCHOOL_A, firstName: "Awa", lastName: "Dossou", classId: "class-a", status: "active", createdAt: "2026-09-01T00:00:00.000Z" },
      { id: "student-a2", schoolId: SCHOOL_A, firstName: "Koffi", lastName: "Dossou", classId: "class-a", status: "active", createdAt: "2026-09-01T00:00:00.000Z" },
      { id: "student-a3", schoolId: SCHOOL_A, firstName: "Inès", lastName: "Houngbo", classId: "class-a", status: "active", createdAt: "2026-09-01T00:00:00.000Z" },
      { id: "student-b1", schoolId: SCHOOL_B, firstName: "Éric", lastName: "Dossou", classId: "class-b", status: "active", createdAt: "2026-09-01T00:00:00.000Z" },
    ],
    guardians: [
      { id: "guardian-a1", schoolId: SCHOOL_A, studentId: "student-a1", fullName: "Mme Dossou", phoneRaw: "01 96 12 34 56", phoneE164: PHONE_A, isPrimary: true, whatsappConsent: true, consentDate: null },
      { id: "guardian-a1b", schoolId: SCHOOL_A, studentId: "student-a2", fullName: "M. Dossou", phoneRaw: "01 96 12 34 56", phoneE164: PHONE_A, isPrimary: true, whatsappConsent: true, consentDate: null },
      { id: "guardian-a2", schoolId: SCHOOL_A, studentId: "student-a3", fullName: "Mme Houngbo", phoneRaw: "01 97 00 00 11", phoneE164: PHONE_OTHER, isPrimary: true, whatsappConsent: true, consentDate: null },
      { id: "guardian-b1", schoolId: SCHOOL_B, studentId: "student-b1", fullName: "Mme Dossou", phoneRaw: "01 96 12 34 56", phoneE164: PHONE_A, isPrimary: true, whatsappConsent: true, consentDate: null },
    ],
    feeItems: [],
    installments: [
      { id: "i-a1-1", schoolId: SCHOOL_A, studentId: "student-a1", label: "Tranche 1", dueDate: "2026-11-01", amountXof: 60_000, position: 1 },
      { id: "i-a1-2", schoolId: SCHOOL_A, studentId: "student-a1", label: "Tranche 2", dueDate: "2027-01-15", amountXof: 40_000, position: 2 },
      { id: "i-a2-1", schoolId: SCHOOL_A, studentId: "student-a2", label: "Tranche 1", dueDate: "2026-12-20", amountXof: 50_000, position: 1 },
      { id: "i-a3-1", schoolId: SCHOOL_A, studentId: "student-a3", label: "Tranche 1", dueDate: "2026-12-10", amountXof: 30_000, position: 1 },
      { id: "i-b1-1", schoolId: SCHOOL_B, studentId: "student-b1", label: "Tranche 1", dueDate: "2026-12-05", amountXof: 25_000, position: 1 },
    ],
    adjustments: [
      { id: "adj-a1", schoolId: SCHOOL_A, studentId: "student-a1", amountXof: 5_000, reason: "Frais de dossier", createdAt: "2026-10-01T00:00:00.000Z" },
    ],
    payments: [
      { id: "pay-a1", schoolId: SCHOOL_A, studentId: "student-a1", paidAt: "2026-12-01", amountXof: 40_000, method: "cash", reference: null, recordedBy: "user-a", status: "valid", reversedOf: null, reversalReason: null, createdAt: "2026-12-01T00:00:00.000Z" },
      { id: "pay-a2", schoolId: SCHOOL_A, studentId: "student-a2", paidAt: "2026-12-02", amountXof: 10_000, method: "mobile_money", reference: "MM-1", recordedBy: "user-a", status: "valid", reversedOf: null, reversalReason: null, createdAt: "2026-12-02T00:00:00.000Z" },
      { id: "pay-a3", schoolId: SCHOOL_A, studentId: "student-a3", paidAt: "2026-12-03", amountXof: 15_000, method: "cash", reference: null, recordedBy: "user-a", status: "valid", reversedOf: null, reversalReason: null, createdAt: "2026-12-03T00:00:00.000Z" },
      { id: "pay-b1", schoolId: SCHOOL_B, studentId: "student-b1", paidAt: "2026-12-04", amountXof: 5_000, method: "cash", reference: null, recordedBy: "user-b", status: "valid", reversedOf: null, reversalReason: null, createdAt: "2026-12-04T00:00:00.000Z" },
    ],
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
    subscriptions: [],
    annualInvoices: [],
    billingAlerts: [],
    emailLog: [],
    paymentReceipts: [
      { id: "rec-a1", schoolId: SCHOOL_A, paymentId: "pay-a1", token: "token-a1", number: "REC-2026-00001", createdAt: "2026-12-01T00:00:00.000Z" },
    ],
    parentAccess: [],
  };
}

const repository = createLocalV2Repository();

beforeAll(() => {
  writeFileSync(store, JSON.stringify(fixture()), "utf8");
});

afterAll(() => {
  writeFileSync(store, JSON.stringify(fixture()), "utf8");
});

describe("portail parent : isolation des données", () => {
  it("ne montre que les enfants du numéro, dans l'école concernée", async () => {
    const portal = await repository.getParentPortalData({
      schoolId: SCHOOL_A,
      phoneE164: PHONE_A,
      today: "2026-12-15",
    });
    expect(portal?.school.name).toBe("École Espoir");
    const ids = portal!.children.map((child) => child.studentId).sort();
    expect(ids).toEqual(["student-a1", "student-a2"]);
    expect(ids).not.toContain("student-a3");
    expect(ids).not.toContain("student-b1");
  });

  it("sépare deux écoles pour un même numéro", async () => {
    const portal = await repository.getParentPortalData({
      schoolId: SCHOOL_B,
      phoneE164: PHONE_A,
      today: "2026-12-15",
    });
    expect(portal?.children.map((child) => child.studentId)).toEqual(["student-b1"]);
    expect(portal?.school.name).toBe("Collège Horizon");
  });

  it("ne renvoie rien pour un numéro absent de l'école", async () => {
    expect(
      await repository.getParentPortalData({
        schoolId: SCHOOL_A,
        phoneE164: PHONE_OTHER,
        today: "2026-12-15",
      }),
    ).not.toBeNull();
    // Le contact existe dans l'école A : depuis l'école B, il n'a aucun enfant.
    expect(
      await repository.getParentPortalData({
        schoolId: SCHOOL_B,
        phoneE164: PHONE_OTHER,
        today: "2026-12-15",
      }),
    ).toBeNull();
    expect(
      await repository.getParentPortalData({
        schoolId: SCHOOL_A,
        phoneE164: "+22900000000",
        today: "2026-12-15",
      }),
    ).toBeNull();
  });

  it("calcule le solde, la prochaine échéance et le reçu du bon paiement", async () => {
    const portal = await repository.getParentPortalData({
      schoolId: SCHOOL_A,
      phoneE164: PHONE_A,
      today: "2026-12-15",
    });
    const awa = portal!.children.find((child) => child.studentId === "student-a1")!;
    expect(awa.className).toBe("CM2");
    expect(awa.academicYearLabel).toBe("2026-2027");
    expect(awa.totalDueXof).toBe(105_000);
    expect(awa.paidTotalXof).toBe(40_000);
    expect(awa.balanceXof).toBe(65_000);
    expect(awa.overdueXof).toBe(20_000);
    expect(awa.status).toBe("Partiel");
    expect(awa.nextDue).toEqual({ label: "Tranche 2", dueDate: "2027-01-15", amountXof: 40_000 });
    expect(awa.payments).toHaveLength(1);
    expect(awa.payments[0].receiptToken).toBe("token-a1");

    const koffi = portal!.children.find((child) => child.studentId === "student-a2")!;
    expect(koffi.overdueXof).toBe(0);
    expect(koffi.status).toBe("À jour");
    expect(koffi.nextDue?.dueDate).toBe("2026-12-20");
    expect(koffi.payments[0].receiptToken).toBeNull();
    expect(koffi.payments[0].reference).toBe("MM-1");
  });

  it("accepte les trois écritures du même numéro béninois", () => {
    const variants = ["0196123456", "+229 96 12 34 56", "002290196123456"];
    for (const variant of variants) {
      const result = normalizeBeninPhone(variant);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.e164).toBe(PHONE_A);
    }
  });
});

describe("accès parent : provision, révocation et unicité", () => {
  it("crée puis remplace le code d'un contact, en gardant la même ligne", async () => {
    const first = await repository.upsertParentAccessCode({
      schoolId: SCHOOL_A,
      guardianId: "guardian-a1",
      phoneE164: PHONE_A,
      codeHash: "hash-1",
      codeFingerprint: "fingerprint-1",
    });
    expect(first?.revokedAt).toBeNull();
    await repository.revokeParentAccess({ schoolId: SCHOOL_A, guardianId: "guardian-a1" });

    const second = await repository.upsertParentAccessCode({
      schoolId: SCHOOL_A,
      guardianId: "guardian-a1",
      phoneE164: PHONE_A,
      codeHash: "hash-2",
      codeFingerprint: "fingerprint-2",
    });
    expect(second?.id).toBe(first?.id);
    expect(second?.codeHash).toBe("hash-2");
    expect(second?.revokedAt).toBeNull();

    const listed = await repository.listParentAccess(SCHOOL_A);
    expect(listed).toHaveLength(1);
    expect(listed[0].codeFingerprint).toBe("fingerprint-2");
  });

  it("refuse une empreinte déjà attribuée à un autre contact", async () => {
    const duplicate = await repository.upsertParentAccessCode({
      schoolId: SCHOOL_A,
      guardianId: "guardian-a2",
      phoneE164: PHONE_OTHER,
      codeHash: "hash-3",
      codeFingerprint: "fingerprint-2",
    });
    expect(duplicate).toBeNull();
  });

  it("retrouve les accès d'un numéro dans plusieurs écoles", async () => {
    await repository.upsertParentAccessCode({
      schoolId: SCHOOL_B,
      guardianId: "guardian-b1",
      phoneE164: PHONE_A,
      codeHash: "hash-b",
      codeFingerprint: "fingerprint-b",
    });
    const rows = await repository.listParentAccessByPhone(PHONE_A);
    expect(rows.map((row) => row.schoolId).sort()).toEqual([SCHOOL_A, SCHOOL_B].sort());
  });

  it("conserve le compteur d'échecs et le verrou", async () => {
    const [row] = await repository.listParentAccess(SCHOOL_A);
    await repository.updateParentAccessState({
      accessId: row.id,
      failedAttempts: 5,
      lockedUntil: "2026-12-15T10:15:00.000Z",
      lastUsedAt: null,
    });
    const updated = await repository.getParentAccessById(row.id);
    expect(updated?.failedAttempts).toBe(5);
    expect(updated?.lockedUntil).toBe("2026-12-15T10:15:00.000Z");
  });

  it("coupe l'accès à la révocation", async () => {
    const revoked = await repository.revokeParentAccess({
      schoolId: SCHOOL_A,
      guardianId: "guardian-a1",
    });
    expect(revoked?.revokedAt).toBeTruthy();
  });
});
