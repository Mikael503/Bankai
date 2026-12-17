import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  const actual = await vi.importActual<typeof import("@/lib/v2/repository")>(
    "@/lib/v2/repository",
  );
  return { ...actual, getV2Repository: () => shared.repository.current };
});

const { createLocalV2Repository } = await import("@/lib/v2/repository");
const { submitV2Action } = await import("@/lib/server/v2-actions");

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-parent-provision-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const SCHOOL = "11111111-1111-4111-8111-111111111111";
const OTHER_SCHOOL = "33333333-3333-4333-8333-333333333333";
const GUARDIAN = "22222222-2222-4222-8222-222222222222";
const DIRECTOR = "44444444-4444-4444-8444-444444444444";

function fixture(): Record<string, unknown> {
  return {
    schools: [
      {
        id: SCHOOL,
        name: "École Espoir",
        phone: "",
        city: "Cotonou",
        subscriptionStatus: "active",
        trialEndsAt: null,
        settings: { reminderRules: {}, templates: {} },
        createdAt: "2026-09-01T00:00:00.000Z",
      },
      {
        id: OTHER_SCHOOL,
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
    academicYears: [],
    classes: [],
    students: [],
    guardians: [
      {
        id: GUARDIAN,
        schoolId: SCHOOL,
        studentId: "student-1",
        fullName: "Mme Dossou",
        phoneRaw: "01 96 12 34 56",
        phoneE164: "+2290196123456",
        isPrimary: true,
        whatsappConsent: true,
        consentDate: null,
      },
    ],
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
    subscriptions: [],
    annualInvoices: [],
    billingAlerts: [],
    emailLog: [],
    paymentReceipts: [],
    parentAccess: [],
  };
}

const repository = createLocalV2Repository();
const directorSession: Session = {
  userId: DIRECTOR,
  email: "directeur@example.test",
  fullName: "Direction",
  role: "director",
  schoolId: SCHOOL,
};

beforeEach(() => {
  writeFileSync(store, JSON.stringify(fixture()), "utf8");
  shared.repository.current = repository as never;
  shared.session.current = directorSession;
  process.env.PARENT_SESSION_SECRET = "secret-parent-de-test";
});

afterEach(() => {
  delete process.env.PARENT_SESSION_SECRET;
});

describe("génération du code d'accès parent", () => {
  it("renvoie un code affiché une seule fois, sans le journaliser", async () => {
    const result = await submitV2Action({ type: "generateParentAccess", guardianId: GUARDIAN });
    expect(result.ok).toBe(true);
    expect(result.parentCode).toMatch(/^[A-HJ-KM-NP-Z2-9]{8}$/);
    expect(result.parentUrl?.endsWith("/parent")).toBe(true);
    expect(result.parentWhatsappUrl?.startsWith("https://wa.me/2290196123456?text=")).toBe(true);

    const snapshot = await repository.getV2Snapshot(SCHOOL);
    const entries = snapshot.auditLog.filter((item) => item.action.startsWith("parent_access."));
    expect(entries).toHaveLength(1);
    expect(entries[0].action).toBe("parent_access.generate");
    expect(entries[0].entityId).toBe(GUARDIAN);
    expect(JSON.stringify(entries[0].details)).not.toContain(result.parentCode!);
    expect(snapshot.outbox).toHaveLength(0);
    expect(JSON.stringify(snapshot.auditLog)).not.toContain(result.parentCode!);

    const [row] = await repository.listParentAccess(SCHOOL);
    expect(row.codeHash).not.toContain(result.parentCode!);
  });

  it("régénère un code différent et trace l'action", async () => {
    const first = await submitV2Action({ type: "generateParentAccess", guardianId: GUARDIAN });
    const second = await submitV2Action({ type: "generateParentAccess", guardianId: GUARDIAN });
    expect(second.ok).toBe(true);
    expect(second.parentCode).not.toBe(first.parentCode);
    expect(second.notice).toContain("ancien code");

    const snapshot = await repository.getV2Snapshot(SCHOOL);
    const actions = snapshot.auditLog
      .filter((item) => item.action.startsWith("parent_access."))
      .map((item) => item.action);
    expect(actions).toEqual(["parent_access.generate", "parent_access.regenerate"]);
  });

  it("révoque l'accès et trace l'action", async () => {
    await submitV2Action({ type: "generateParentAccess", guardianId: GUARDIAN });
    const revoked = await submitV2Action({ type: "revokeParentAccess", guardianId: GUARDIAN });
    expect(revoked.ok).toBe(true);

    const [row] = await repository.listParentAccess(SCHOOL);
    expect(row.revokedAt).toBeTruthy();
    const snapshot = await repository.getV2Snapshot(SCHOOL);
    expect(snapshot.auditLog.some((item) => item.action === "parent_access.revoke")).toBe(true);
  });

  it("refuse un contact d'une autre école", async () => {
    shared.session.current = {
      ...directorSession,
      schoolId: OTHER_SCHOOL,
      userId: "55555555-5555-4555-8555-555555555555",
    };
    const result = await submitV2Action({ type: "generateParentAccess", guardianId: GUARDIAN });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("introuvable");
  });

  it("refuse de générer sans PARENT_SESSION_SECRET", async () => {
    delete process.env.PARENT_SESSION_SECRET;
    const result = await submitV2Action({ type: "generateParentAccess", guardianId: GUARDIAN });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("indisponible");
    expect(await repository.listParentAccess(SCHOOL)).toHaveLength(0);
  });
});
