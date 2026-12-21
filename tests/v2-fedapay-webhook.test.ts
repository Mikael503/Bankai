import { createHmac } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-fedapay-webhook-"));
const store = join(directory, "store.json");
const secret = "wh_sandbox_test_secret";
process.env.DEMO_STORE_PATH = store;
process.env.RATE_LIMIT_MAX_REQUESTS = "100";
const previousEnv = {
  gateway: process.env.PAYMENT_GATEWAY,
  secret: process.env.PAYMENT_WEBHOOK_SECRET,
};

const schoolId = "ec938a2e-1ca7-44f0-9333-01855222db57";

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
      effectiveFrom: "2026-11-29",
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
let invoiceId = "";

beforeAll(() => {
  process.env.PAYMENT_GATEWAY = "fedapay";
  process.env.PAYMENT_WEBHOOK_SECRET = secret;
});

afterAll(() => {
  if (previousEnv.gateway === undefined) delete process.env.PAYMENT_GATEWAY;
  else process.env.PAYMENT_GATEWAY = previousEnv.gateway;
  if (previousEnv.secret === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET;
  else process.env.PAYMENT_WEBHOOK_SECRET = previousEnv.secret;
});

beforeEach(async () => {
  writeFileSync(store, JSON.stringify(fixture()), "utf8");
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
  const invoice = await repository.createAnnualInvoice({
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
  invoiceId = invoice!.id;
  await repository.setInvoiceGatewayReference(invoiceId, "trx_fedapay_1");
});

function fedapayEvent(
  overrides: { event?: Record<string, unknown>; entity?: Record<string, unknown> } = {},
): string {
  return JSON.stringify({
    name: "transaction.approved",
    object: "transaction",
    object_id: 565024,
    entity: {
      id: 565024,
      reference: "trx_fedapay_1",
      amount: 100_000,
      status: "approved",
      custom_metadata: { school_id: schoolId, invoice_id: invoiceId },
      ...overrides.entity,
    },
    ...overrides.event,
  });
}

function signedRequest(
  body: string,
  options: {
    timestamp?: number;
    scheme?: string;
    header?: string;
    signature?: string;
    bodyToSend?: string;
  } = {},
): Request {
  const timestamp = options.timestamp ?? Math.floor(Date.now() / 1000);
  const scheme = options.scheme ?? "s";
  const signature =
    options.signature ??
    createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return new Request("http://localhost/api/webhooks/payment", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [options.header ?? "x-fedapay-signature"]: `t=${timestamp},${scheme}=${signature}`,
      "x-forwarded-for": "127.0.0.1",
    },
    body: options.bodyToSend ?? body,
  });
}

describe("webhook de paiement FedaPay", () => {
  it("soldé la facture annuelle et active l'abonnement une seule fois", async () => {
    const body = fedapayEvent();
    const first = await POST(signedRequest(body));
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, duplicate: false });
    expect((await repository.getSubscription(schoolId))?.status).toBe("active");
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.annualInvoices?.find((invoice) => invoice.id === invoiceId)?.status).toBe(
      "paid",
    );
    expect(snapshot.gatewayEvents).toHaveLength(1);
    expect(snapshot.gatewayEvents?.[0].providerEventId).toBe("fedapay:trx_fedapay_1");

    const replay = await POST(signedRequest(body));
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ ok: true, duplicate: true });
    expect((await repository.getV2Snapshot(schoolId)).gatewayEvents).toHaveLength(1);
  });

  it("ignore transaction.transferred déjà traité par transaction.approved", async () => {
    await POST(signedRequest(fedapayEvent()));
    const transferred = await POST(
      signedRequest(fedapayEvent({ event: { name: "transaction.transferred" } })),
    );
    expect(transferred.status).toBe(200);
    expect(await transferred.json()).toMatchObject({ ok: true, duplicate: true });
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.gatewayEvents).toHaveLength(1);
    expect(
      snapshot.auditLog?.filter((entry) => entry.action === "subscription.invoice.paid"),
    ).toHaveLength(1);
  });

  it("ne recrédite pas une facture déjà payée par une seconde transaction", async () => {
    await POST(signedRequest(fedapayEvent()));
    await repository.setInvoiceGatewayReference(invoiceId, "trx_fedapay_2");
    const second = await POST(
      signedRequest(fedapayEvent({ entity: { id: 565025, reference: "trx_fedapay_2" } })),
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ ok: true, duplicate: true });
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.gatewayEvents).toHaveLength(1);
    expect(
      snapshot.auditLog?.filter((entry) => entry.action === "subscription.invoice.paid"),
    ).toHaveLength(1);
    expect(
      snapshot.annualInvoices?.find((invoice) => invoice.id === invoiceId)?.gatewayReference,
    ).toBe("trx_fedapay_1");
  });

  it("enregistre un échec sans changer le statut", async () => {
    const response = await POST(
      signedRequest(
        fedapayEvent({
          event: { name: "transaction.declined" },
          entity: { status: "declined" },
        }),
      ),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, failed: true, duplicate: false });
    expect((await repository.getSubscription(schoolId))?.status).toBe("trial");
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.annualInvoices?.find((invoice) => invoice.id === invoiceId)?.status).toBe(
      "due",
    );
    expect(snapshot.gatewayEvents?.[0]).toMatchObject({
      providerEventId: "fedapay:transaction.declined:trx_fedapay_1",
      eventType: "payment.failed",
    });
  });

  it("ignore les événements non liés au paiement et les montants incohérents", async () => {
    const created = await POST(
      signedRequest(fedapayEvent({ event: { name: "transaction.created" } })),
    );
    expect(created.status).toBe(200);
    expect(await created.json()).toMatchObject({ ok: true, ignored: true });

    const mismatch = await POST(
      signedRequest(fedapayEvent({ entity: { amount: 500 } })),
    );
    expect(mismatch.status).toBe(200);
    expect(await mismatch.json()).toMatchObject({ ok: true, ignored: true });
    expect((await repository.getSubscription(schoolId))?.status).toBe("trial");
    expect((await repository.getV2Snapshot(schoolId)).gatewayEvents).toHaveLength(0);
  });

  it("active la licence d'une école sans abonnement préalable", async () => {
    const base = fixture();
    writeFileSync(
      store,
      JSON.stringify({
        ...base,
        schools: [{ id: schoolId, subscriptionStatus: "trial", trialEndsAt: "2027-01-20" }],
        subscriptions: [],
      }),
      "utf8",
    );
    const licence = await repository.createAnnualInvoice({
      schoolId,
      academicYearLabel: "Licence v1",
      periodStart: "2026-12-21",
      periodEnd: "2027-12-21",
      amountXof: 100_000,
      billedStudents: 0,
      unitPriceXof: 100_000,
      bracketSize: 0,
      prorated: false,
      invoiceKind: "licence",
      planId: null,
      planVersion: 1,
    });
    await repository.setInvoiceGatewayReference(licence!.id, "trx_licence_1");
    const response = await POST(
      signedRequest(
        fedapayEvent({
          entity: {
            reference: "trx_licence_1",
            custom_metadata: { school_id: schoolId, invoice_id: licence!.id },
          },
        }),
      ),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, duplicate: false });
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.school.subscriptionStatus).toBe("active");
    expect(snapshot.school.licencePaidAt).toBeTruthy();
    expect(snapshot.school.maintenanceDueAt).toBeTruthy();
    expect((await repository.getSubscription(schoolId))?.status).toBe("active");
    expect(snapshot.annualInvoices?.find((item) => item.id === licence!.id)?.status).toBe("paid");
  });

  it("retrouve la facture par métadonnées après un second checkout", async () => {
    await repository.setInvoiceGatewayReference(invoiceId, "trx_fedapay_2");
    const response = await POST(
      signedRequest(fedapayEvent({ entity: { reference: "trx_fedapay_1" } })),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, duplicate: false });
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.annualInvoices?.find((invoice) => invoice.id === invoiceId)?.status).toBe(
      "paid",
    );
    expect(snapshot.gatewayEvents?.[0].providerEventId).toBe("fedapay:trx_fedapay_1");
  });

  it("utilise la référence de transaction sans métadonnées", async () => {
    const body = fedapayEvent({ entity: { custom_metadata: null } });
    const response = await POST(signedRequest(body));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, duplicate: false });
    expect(
      (await repository.getV2Snapshot(schoolId)).annualInvoices?.find(
        (invoice) => invoice.id === invoiceId,
      )?.status,
    ).toBe("paid");
  });

  it("rejette une signature absente, altérée ou au mauvais schéma", async () => {
    const body = fedapayEvent();
    expect((await POST(signedRequest(body, { header: "x-webhook-signature" }))).status).toBe(401);
    expect((await POST(signedRequest(body, { scheme: "v1" }))).status).toBe(401);
    expect(
      (await POST(signedRequest(body, { signature: "0".repeat(64) }))).status,
    ).toBe(401);
    expect(
      (await POST(signedRequest(body, { bodyToSend: `${body} ` }))).status,
    ).toBe(401);
    expect((await repository.getV2Snapshot(schoolId)).gatewayEvents).toHaveLength(0);
  });

  it("rejette un événement de paiement incomplet", async () => {
    const body = JSON.stringify({ name: "transaction.approved" });
    const response = await POST(signedRequest(body));
    expect(response.status).toBe(400);
  });
});
