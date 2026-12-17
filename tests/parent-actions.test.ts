import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashParentCode, parentCodeFingerprint } from "@/lib/parent/code";
import { PARENT_GENERIC_ERROR, PARENT_SESSION_COOKIE } from "@/lib/parent/config";
import { parentAccessVersion, verifyParentSession } from "@/lib/parent/session";
import type { V2Repository } from "@/lib/v2/types";

const shared = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  options: null as Record<string, unknown> | null,
  repository: { current: null as V2Repository | null },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      shared.jar.has(name) ? { name, value: shared.jar.get(name)! } : undefined,
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      shared.jar.set(name, value);
      shared.options = options ?? null;
    },
    delete: (target: string | { name: string }) => {
      shared.jar.delete(typeof target === "string" ? target : target.name);
    },
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }),
}));
vi.mock("@/lib/v2/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/v2/repository")>(
    "@/lib/v2/repository",
  );
  return { ...actual, getV2Repository: () => shared.repository.current };
});

const { createLocalV2Repository } = await import("@/lib/v2/repository");
const { parentSignIn, parentSignOut } = await import("@/lib/server/parent-actions");

const SECRET = "secret-parent-de-test";
const directory = mkdtempSync(join(tmpdir(), "suivi-frais-parent-actions-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const SCHOOL = "11111111-1111-4111-8111-111111111111";
const GUARDIAN = "22222222-2222-4222-8222-222222222222";
const PHONE = "+2290196123456";
const CODE = "ABCD2345";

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
        phoneE164: PHONE,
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

async function seedAccess(code = CODE): Promise<void> {
  await repository.upsertParentAccessCode({
    schoolId: SCHOOL,
    guardianId: GUARDIAN,
    phoneE164: PHONE,
    codeHash: hashParentCode(code),
    codeFingerprint: parentCodeFingerprint(code, SECRET),
  });
}

beforeEach(() => {
  writeFileSync(store, JSON.stringify(fixture()), "utf8");
  shared.repository.current = repository as never;
  shared.jar.clear();
  shared.options = null;
  process.env.PARENT_SESSION_SECRET = SECRET;
});

afterEach(() => {
  vi.useRealTimers();
  delete process.env.PARENT_SESSION_SECRET;
});

describe("connexion parent", () => {
  it("accepte le numéro et le code, puis pose un cookie signé", async () => {
    await seedAccess();
    const result = await parentSignIn({ phone: "01 96 12 34 56", code: "abcd 2345" });
    expect(result.ok).toBe(true);

    const token = shared.jar.get(PARENT_SESSION_COOKIE);
    expect(token).toBeTruthy();
    const session = verifyParentSession(token!, SECRET);
    expect(session?.schoolId).toBe(SCHOOL);
    expect(session?.guardianId).toBe(GUARDIAN);
    expect(session?.phoneE164).toBe(PHONE);

    expect(shared.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/parent",
      maxAge: 14 * 86_400,
    });

    const [row] = await repository.listParentAccess(SCHOOL);
    expect(row.failedAttempts).toBe(0);
    expect(row.lastUsedAt).toBeTruthy();
  });

  it("renvoie le même message pour un mauvais code et pour un numéro inconnu", async () => {
    await seedAccess();
    const wrongCode = await parentSignIn({ phone: "0196123456", code: "ZZZZ2345" });
    const unknownPhone = await parentSignIn({ phone: "0197000011", code: CODE });
    expect(wrongCode).toEqual({ ok: false, error: PARENT_GENERIC_ERROR });
    expect(unknownPhone).toEqual({ ok: false, error: PARENT_GENERIC_ERROR });
    expect(shared.jar.has(PARENT_SESSION_COOKIE)).toBe(false);

    const [row] = await repository.listParentAccess(SCHOOL);
    expect(row.failedAttempts).toBe(1);
  });

  it("verrouille après 5 échecs puis rouvre après 15 minutes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
    await seedAccess();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = await parentSignIn({ phone: PHONE, code: "ZZZZ2345" });
      expect(result.ok).toBe(false);
      expect(result.error).toBe(PARENT_GENERIC_ERROR);
    }
    const [locked] = await repository.listParentAccess(SCHOOL);
    expect(locked.failedAttempts).toBe(5);
    expect(locked.lockedUntil).toBe("2026-12-15T10:15:00.000Z");

    const duringLock = await parentSignIn({ phone: PHONE, code: CODE });
    expect(duringLock.ok).toBe(false);
    expect(shared.jar.has(PARENT_SESSION_COOKIE)).toBe(false);

    vi.setSystemTime(new Date("2026-12-15T10:16:00.000Z"));
    const afterLock = await parentSignIn({ phone: PHONE, code: CODE });
    expect(afterLock.ok).toBe(true);
    const [row] = await repository.listParentAccess(SCHOOL);
    expect(row.failedAttempts).toBe(0);
    expect(row.lockedUntil).toBeNull();
  });

  it("refuse un code révoqué", async () => {
    await seedAccess();
    await repository.revokeParentAccess({ schoolId: SCHOOL, guardianId: GUARDIAN });
    const result = await parentSignIn({ phone: PHONE, code: CODE });
    expect(result.ok).toBe(false);
    expect(result.error).toBe(PARENT_GENERIC_ERROR);
  });

  it("invalide immédiatement l'ancien code après régénération", async () => {
    await seedAccess("ABCD2345");
    await seedAccess("WXYZ6789");

    const oldCode = await parentSignIn({ phone: PHONE, code: "ABCD2345" });
    expect(oldCode.ok).toBe(false);

    const newCode = await parentSignIn({ phone: PHONE, code: "WXYZ6789" });
    expect(newCode.ok).toBe(true);
  });

  it("invalide aussi une session ouverte quand le code est régénéré", async () => {
    const { activeParentAccess } = await import("@/lib/parent/session-store");
    await seedAccess("ABCD2345");
    await parentSignIn({ phone: PHONE, code: "ABCD2345" });
    const session = verifyParentSession(shared.jar.get(PARENT_SESSION_COOKIE)!, SECRET)!;
    const [before] = await repository.listParentAccess(SCHOOL);
    expect(session.version).toBe(parentAccessVersion(before.codeHash, SECRET));
    expect(await activeParentAccess(session, repository, SECRET)).not.toBeNull();

    await seedAccess("WXYZ6789");
    expect(await activeParentAccess(session, repository, SECRET)).toBeNull();
    const [after] = await repository.listParentAccess(SCHOOL);
    expect(session.version).not.toBe(parentAccessVersion(after.codeHash, SECRET));
  });

  it("refuse de s'activer sans PARENT_SESSION_SECRET", async () => {
    await seedAccess();
    delete process.env.PARENT_SESSION_SECRET;
    const result = await parentSignIn({ phone: PHONE, code: CODE });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("indisponible");
    expect(shared.jar.has(PARENT_SESSION_COOKIE)).toBe(false);
  });

  it("supprime le cookie à la déconnexion", async () => {
    await seedAccess();
    await parentSignIn({ phone: PHONE, code: CODE });
    expect(shared.jar.has(PARENT_SESSION_COOKIE)).toBe(true);
    await parentSignOut();
    expect(shared.jar.has(PARENT_SESSION_COOKIE)).toBe(false);
  });
});
