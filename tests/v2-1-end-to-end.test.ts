import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { runAnnualSubscriptionCycle } from "@/lib/v2/annual-lifecycle";
import { readAnnualConfig } from "@/lib/v2/annual-pricing";
import { readV2Config } from "@/lib/v2/config";
import { createLocalV2Repository } from "@/lib/v2/repository";
import { buildPreview } from "@/lib/v2/scheduler";
import { evaluateSending } from "@/lib/v2/sending-policy";
import type { SubscriptionStatus } from "@/lib/types";
import type { V2Snapshot } from "@/lib/v2/types";
import { makeSnapshot, TODAY } from "./helpers";

const directory = mkdtempSync(join(tmpdir(), "suivi-frais-v21-cycle-"));
const store = join(directory, "store.json");
process.env.DEMO_STORE_PATH = store;

const fixture = readFileSync("src/demo/demo-seed.json", "utf8").replace(/^\uFEFF/, "");
const repository = createLocalV2Repository();
const schoolId = "11111111-1111-4111-8111-111111111111";
const settings = readAnnualConfig();
const cycleNow = new Date("2026-11-28T07:00:00.000Z");

function v2Snapshot(status: SubscriptionStatus, periodEnd: string | null): V2Snapshot {
  const base = makeSnapshot();
  return {
    ...base,
    school: { ...base.school, subscriptionStatus: status },
    messagingSettings: {
      schoolId: base.school.id,
      autoEnabled: true,
      sendHour: 8,
      quietHoursStart: 20,
      quietHoursEnd: 7,
      dailyCap: 20,
      monthlyCap: 100,
    },
    templates: [{
      id: "template-1",
      schoolId: base.school.id,
      ruleKey: "late",
      providerTemplateName: "late_fr_v1",
      language: "fr",
      variables: [],
      approvalStatus: "approved",
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    outbox: [],
    messageEvents: [],
    inboundMessages: [],
    consentEvents: [{
      id: "consent-1",
      schoolId: base.school.id,
      guardianId: "guardian-1",
      action: "granted",
      source: "form",
      recordedBy: "director-1",
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    invoices: [],
    gatewayEvents: [],
    platformSettings: { globalSendingEnabled: true, messageRateXof: 100, graceDays: 30 },
    annualSettings: settings,
    subscription: {
      id: "subscription-1",
      schoolId: base.school.id,
      academicYearId: null,
      academicYearLabel: "2026-2027",
      status,
      trialEndsAt: null,
      periodStart: null,
      periodEnd,
      billedStudents: 150,
      billedAmountXof: 67_500,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  };
}

beforeAll(() => {
  writeFileSync(store, fixture, "utf8");
});

describe("envoi annuel V2.1", () => {
  const config = readV2Config({
    PRODUCTION_SENDING: "true",
    ALLOWED_TEST_NUMBERS: "+2290196123456",
  });

  it("envoie en retard et coupe l'envoi en suspension", () => {
    const late = v2Snapshot("past_due", "2026-11-15");
    const suspended = v2Snapshot("suspended", "2027-08-31");
    const candidateLate = buildPreview(late, TODAY, config)[0].candidate;
    const candidateSuspended = buildPreview(suspended, TODAY, config)[0].candidate;

    expect(evaluateSending(late, candidateLate, TODAY, config)).toEqual({ ok: true });
    expect(evaluateSending(suspended, candidateSuspended, TODAY, config)).toMatchObject({
      ok: false,
      code: "subscription_inactive",
    });
  });
});

describe("cycle quotidien annuel V2.1", () => {
  it("dérive le statut, alerte sur la tranche et ne duplique pas la facture", async () => {
    await repository.upsertSubscription({
      schoolId,
      academicYearId: "33333333-3333-4333-8333-333333333333",
      academicYearLabel: "2025-2026",
      status: "active",
      trialEndsAt: null,
      periodStart: "2025-11-19",
      periodEnd: "2026-11-18",
      billedStudents: 100,
      billedAmountXof: 45_000,
    });

    const first = await runAnnualSubscriptionCycle(repository, settings, cycleNow);
    expect(first.statusesUpdated).toBeGreaterThanOrEqual(1);
    expect(first.alertsCreated).toBeGreaterThanOrEqual(1);

    const subscription = await repository.getSubscription(schoolId);
    expect(subscription?.status).toBe("past_due");

    const snapshot = await repository.getV2Snapshot(schoolId);
    expect(snapshot.annualInvoices).toHaveLength(1);
    expect(snapshot.annualInvoices?.[0]?.amountXof).toBe(90_000);

    const second = await runAnnualSubscriptionCycle(repository, settings, cycleNow);
    expect(second.statusesUpdated).toBe(0);
    expect(second.alertsCreated).toBe(0);
    expect((await repository.getV2Snapshot(schoolId)).annualInvoices).toHaveLength(1);
  });
});
