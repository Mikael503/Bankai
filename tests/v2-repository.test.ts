import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createLocalV2Repository } from "@/lib/v2/repository";
import type { OutboxCandidate } from "@/lib/v2/types";

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v2-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const schoolId = "ec938a2e-1ca7-44f0-9333-01855222db57";

// Configuration par défaut (pas de données de démo)
const fixture = {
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
  pricePlan: { id: "p1", code: "licence", version: 1, licenceXof: 0, maintenanceXof: 0, maintenancePeriodMonths: 12, effectiveFrom: new Date().toISOString().slice(0, 10), retiredAt: null },
  billingOverrides: [],
  subscriptions: [],
  annualInvoices: [],
  billingAlerts: [],
  emailLog: [],
};

const repository = createLocalV2Repository();
writeFileSync(store, JSON.stringify(fixture), "utf8");

const candidate: OutboxCandidate = {
  schoolId,
  studentId: "student-1",
  guardianId: "guardian-1",
  installmentId: "installment-1",
  ruleKey: "late",
  idempotencyKey: `${schoolId}|student-1|installment-1|late|2026-11-26`,
  messageText: "Bonjour, il reste 10 000 FCFA à régler.",
  phoneE164: "+2290196123456",
  costEstimateXof: 0,
  scheduledFor: "2026-11-26T07:00:00.000Z",
};

beforeAll(() => {
  writeFileSync(store, JSON.stringify(fixture), "utf8");
});

describe("file d'envoi V2 locale", () => {
  it("lit une configuration par école désactivée par défaut", async () => {
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.messagingSettings.autoEnabled).toBe(false);
    expect(snapshot.messagingSettings.sendHour).toBe(8);
    expect(snapshot.messagingSettings.quietHoursStart).toBe(20);
    expect(snapshot.platformSettings.globalSendingEnabled).toBe(false);
  });

  it("n'insère qu'une seule fois une même clé d'idempotence", async () => {
    await repository.setSchoolSubscription(schoolId, "active", null);
    expect(await repository.insertOutbox(candidate)).toBe(true);
    expect(await repository.insertOutbox(candidate)).toBe(false);
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.outbox).toHaveLength(1);
    expect(snapshot.outbox[0].status).toBe("scheduled");
  });

  it("met à jour le statut et le fournisseur sans créer de doublon", async () => {
    await repository.updateOutbox(candidate.idempotencyKey, {
      status: "sent",
      providerMessageId: "mock-1",
      attempts: 1,
    });
    const snapshot = await repository.getV2Snapshot(schoolId);
    const message = snapshot.outbox.find((item) => item.idempotencyKey === candidate.idempotencyKey);
    expect(message?.status).toBe("sent");
    expect(message?.providerMessageId).toBe("mock-1");
    expect(message?.attempts).toBe(1);
  });

  it("liste les écoles présentes dans le magasin local", async () => {
    expect(await repository.listSchoolIds()).toContain(schoolId);
  });

  it("refuse la file d'envoi pour une école en essai", async () => {
    await repository.setSchoolSubscription(schoolId, "trial", "2026-12-31");
    const refused = await repository.insertOutbox({
      ...candidate,
      idempotencyKey: `${candidate.idempotencyKey}|essai`,
    });
    expect(refused).toBe(false);
    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(
      snapshot.outbox.some((item) => item.idempotencyKey.endsWith("|essai")),
    ).toBe(false);
  });
});
