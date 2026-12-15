import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v22-maintenance-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const schoolId = "ec938a2e-1ca7-44f0-9333-01855222db57";
const adminId = "22222222-2222-4222-8222-222222222222";
const directorId = "11111111-1111-4111-8111-111111111111";

function fixture(): Record<string, unknown> {
  return {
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
    pricePlan: {
      id: "p1",
      code: "licence",
      version: 1,
      licenceXof: 100_000,
      maintenanceXof: 30_000,
      maintenancePeriodMonths: 12,
      effectiveFrom: "2026-01-01",
      retiredAt: null,
    },
    billingOverrides: [],
    subscriptions: [],
    annualInvoices: [],
    billingAlerts: [],
    emailLog: [],
  };
}

const repository = createLocalV2Repository();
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

/** Licence réglée, première maintenance payée, échéance suivante dépassée. */
async function seedLicenceAndPaidMaintenance(): Promise<void> {
  writeFileSync(store, JSON.stringify(fixture()), "utf8");
  await repository.setLicencePaid({
    schoolId,
    paidAt: "2025-12-01",
    maintenanceDueAt: "2026-12-01",
  });
  const first = await repository.createAnnualInvoice({
    schoolId,
    academicYearLabel: "Maintenance 2025-12-01",
    periodStart: "2025-12-01",
    periodEnd: "2026-12-01",
    amountXof: 30_000,
    billedStudents: 0,
    unitPriceXof: 30_000,
    bracketSize: 0,
    prorated: false,
    invoiceKind: "maintenance",
    planId: "p1",
    planVersion: 1,
  });
  await repository.setInvoiceGatewayReference(first!.id, "ref-maint-1");
  await repository.markAnnualInvoicePaid({
    providerEventId: "evt-maint-1",
    gatewayReference: "ref-maint-1",
  });
}

beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
  shared.repository.current = repository as never;
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  writeFileSync(store, JSON.stringify(fixture()), "utf8");
  shared.session.current = directorSession;
});

describe("renouvellement de la maintenance V2.2", () => {
  it("crée une 2e facture de maintenance et repousse l'échéance d'un an après paiement", async () => {
    await seedLicenceAndPaidMaintenance();
    shared.session.current = directorSession;

    const result = await submitV2Action({ type: "startCheckout" });
    expect(result.ok).toBe(true);

    const snapshot = await repository.getV2Snapshot(schoolId);
    const maintenance = (snapshot.annualInvoices ?? []).filter(
      (invoice) => invoice.invoiceKind === "maintenance",
    );
    expect(maintenance).toHaveLength(2);
    expect(
      maintenance.find((invoice) => invoice.academicYearLabel === "Maintenance 2025-12-01")?.status,
    ).toBe("paid");
    const renewed = maintenance.find(
      (invoice) => invoice.academicYearLabel === "Maintenance 2026-12-01",
    );
    expect(renewed).toBeDefined();
    expect(renewed?.amountXof).toBe(30_000);
    expect(renewed?.status).toBe("paid");
    expect(snapshot.school.maintenanceDueAt).toBe("2027-12-15");
  });

  it("ne crée pas de doublon quand startCheckout est appelé deux fois pour la même période", async () => {
    await seedLicenceAndPaidMaintenance();
    shared.session.current = directorSession;

    const previous = {
      gateway: process.env.PAYMENT_GATEWAY,
      url: process.env.PAYMENT_API_URL,
      key: process.env.PAYMENT_API_KEY,
    };
    process.env.PAYMENT_GATEWAY = "http";
    process.env.PAYMENT_API_URL = "https://pay.example.test/checkout";
    process.env.PAYMENT_API_KEY = "test-key";
    const requests: Array<{ invoiceId: string }> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      requests.push(JSON.parse(String(init?.body)) as { invoiceId: string });
      return new Response(
        JSON.stringify({ reference: `ref-${requests.length}`, checkout_url: `${url}/${requests.length}` }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const first = await submitV2Action({ type: "startCheckout" });
      const second = await submitV2Action({ type: "startCheckout" });
      expect(first.ok).toBe(true);
      expect(second.ok).toBe(true);

      const snapshot = await repository.getV2Snapshot(schoolId);
      const maintenance = (snapshot.annualInvoices ?? []).filter(
        (invoice) => invoice.invoiceKind === "maintenance",
      );
      expect(maintenance).toHaveLength(2);
      const renewed = maintenance.filter(
        (invoice) => invoice.academicYearLabel === "Maintenance 2026-12-01",
      );
      expect(renewed).toHaveLength(1);
      expect(renewed[0].status).toBe("due");

      expect(requests).toHaveLength(2);
      expect(requests[0].invoiceId).toBe(requests[1].invoiceId);
    } finally {
      vi.unstubAllGlobals();
      if (previous.gateway === undefined) delete process.env.PAYMENT_GATEWAY;
      else process.env.PAYMENT_GATEWAY = previous.gateway;
      if (previous.url === undefined) delete process.env.PAYMENT_API_URL;
      else process.env.PAYMENT_API_URL = previous.url;
      if (previous.key === undefined) delete process.env.PAYMENT_API_KEY;
      else process.env.PAYMENT_API_KEY = previous.key;
    }
  });

  it("facture aussi la 2e maintenance depuis generateInvoice", async () => {
    await seedLicenceAndPaidMaintenance();
    shared.session.current = adminSession;

    const result = await submitV2Action({ type: "generateInvoice", schoolId });
    expect(result.ok).toBe(true);
    expect(result.notice).toContain("Maintenance facturée");

    const snapshot = await repository.getV2Snapshot(schoolId);
    const maintenance = (snapshot.annualInvoices ?? []).filter(
      (invoice) => invoice.invoiceKind === "maintenance",
    );
    expect(maintenance).toHaveLength(2);
    expect(
      maintenance.find((invoice) => invoice.academicYearLabel === "Maintenance 2025-12-01")?.status,
    ).toBe("paid");
    expect(
      maintenance.find((invoice) => invoice.academicYearLabel === "Maintenance 2026-12-01")?.status,
    ).toBe("due");
  });
});
