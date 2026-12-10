import { createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { V2Repository } from "@/lib/v2/types";

const shared = vi.hoisted(() => ({
  repository: { current: null as V2Repository | null },
}));

vi.mock("@/lib/v2/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/v2/repository")>("@/lib/v2/repository");
  return {
    ...actual,
    getV2Repository: () => shared.repository.current,
  };
});

const { createLocalV2Repository } = await import("@/lib/v2/repository");
const { POST } = await import("@/app/api/webhooks/payment/route");

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v21-webhook-"));
const store = join(directory, "store.json");
const secret = "secret-de-test-webhook";
process.env.DEMO_STORE_PATH = store;
process.env.PAYMENT_WEBHOOK_SECRET = secret;
process.env.RATE_LIMIT_MAX_REQUESTS = "100";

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

function signedRequest(body: string): Request {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return new Request("http://localhost/api/webhooks/payment", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-signature": `t=${timestamp},v1=${signature}`,
      "x-forwarded-for": "127.0.0.1",
    },
    body,
  });
}

beforeAll(async () => {
  writeFileSync(store, JSON.stringify(fixture), "utf8");
  shared.repository.current = repository;
  await repository.upsertSubscription({
    schoolId,
    academicYearId: null,
    academicYearLabel: "2026-2027",
    status: "trial",
    trialEndsAt: "2026-09-30",
    periodStart: null,
    periodEnd: null,
    billedStudents: 200,
    billedAmountXof: 100_000,
  });
  await repository.createAnnualInvoice({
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
  const snapshot = await repository.getV2Snapshot(schoolId);
  await repository.setInvoiceGatewayReference(snapshot.annualInvoices![0].id, "ref-webhook-v21");
});

describe("webhook de paiement annuel", () => {
  it("soldé la facture et active l'abonnement une seule fois", async () => {
    const body = JSON.stringify({
      provider_event_id: "evt-webhook-v21",
      gateway_reference: "ref-webhook-v21",
      event: "payment.succeeded",
    });

    const first = await POST(signedRequest(body));
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, duplicate: false });
    expect((await repository.getSubscription(schoolId))?.status).toBe("active");

    const replay = await POST(signedRequest(body));
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ ok: true, duplicate: true });
    expect((await repository.getV2Snapshot(schoolId)).gatewayEvents).toHaveLength(1);
  });

  it("enregistre un échec sans changer le statut", async () => {
    const body = JSON.stringify({
      provider_event_id: "evt-webhook-echec",
      gateway_reference: "ref-webhook-v21",
      event: "payment.failed",
    });
    const response = await POST(signedRequest(body));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, failed: true, duplicate: false });
    expect((await repository.getSubscription(schoolId))?.status).toBe("active");
  });

  it("rejette une signature invalide", async () => {
    const request = new Request("http://localhost/api/webhooks/payment", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        provider_event_id: "evt-invalide",
        gateway_reference: "ref-webhook-v21",
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(401);
  });
});
