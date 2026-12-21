import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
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

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-fedapay-checkout-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;
const previousEnv = {
  gateway: process.env.PAYMENT_GATEWAY,
  url: process.env.PAYMENT_API_URL,
  key: process.env.PAYMENT_API_KEY,
  appUrl: process.env.APP_URL,
};

const schoolId = "ec938a2e-1ca7-44f0-9333-01855222db57";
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
const directorSession: Session = {
  userId: directorId,
  email: "directeur@example.test",
  fullName: "Direction",
  role: "director",
  schoolId,
};

beforeEach(() => {
  writeFileSync(store, JSON.stringify(fixture()), "utf8");
  shared.repository.current = repository;
  shared.session.current = directorSession;
  process.env.PAYMENT_GATEWAY = "fedapay";
  process.env.PAYMENT_API_URL = "https://sandbox-api.fedapay.com/v1";
  process.env.PAYMENT_API_KEY = "sk_sandbox_test";
  process.env.APP_URL = "https://schoolhub-bj.vercel.app";
});

afterAll(() => {
  vi.unstubAllGlobals();
  if (previousEnv.gateway === undefined) delete process.env.PAYMENT_GATEWAY;
  else process.env.PAYMENT_GATEWAY = previousEnv.gateway;
  if (previousEnv.url === undefined) delete process.env.PAYMENT_API_URL;
  else process.env.PAYMENT_API_URL = previousEnv.url;
  if (previousEnv.key === undefined) delete process.env.PAYMENT_API_KEY;
  else process.env.PAYMENT_API_KEY = previousEnv.key;
  if (previousEnv.appUrl === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = previousEnv.appUrl;
});

describe("checkout FedaPay", () => {
  it("crée un paiement FedaPay et enregistre la référence sur la facture", async () => {
    const requests: Array<{ url: string; body: Record<string, unknown> | null }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        requests.push({
          url,
          body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
        });
        if (url.endsWith("/transactions")) {
          return new Response(
            JSON.stringify({
              "v1/transaction": { id: 565024, reference: "trx_test_checkout" },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            token: "jeton",
            url: "https://sandbox-process.fedapay.com/pay",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );

    const result = await submitV2Action({ type: "startCheckout" });
    expect(result).toMatchObject({
      ok: true,
      url: "https://sandbox-process.fedapay.com/pay",
    });
    expect(result.notice).toBeUndefined();

    const snapshot = await repository.getV2Snapshot(schoolId);
    const invoice = snapshot.annualInvoices?.find(
      (item) => item.invoiceKind === "licence",
    );
    expect(invoice?.amountXof).toBe(100_000);
    expect(invoice?.status).toBe("due");
    expect(invoice?.gatewayReference).toBe("trx_test_checkout");
    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({
      url: "https://sandbox-api.fedapay.com/v1/transactions",
      body: {
        description: "Licence SchoolHub",
        amount: 100_000,
        currency: { iso: "XOF" },
        callback_url: "https://schoolhub-bj.vercel.app/abonnement?paid=1",
        custom_metadata: { school_id: schoolId, invoice_id: invoice?.id },
      },
    });
    expect(requests[1].url).toBe(
      "https://sandbox-api.fedapay.com/v1/transactions/565024/token",
    );
  });
});
