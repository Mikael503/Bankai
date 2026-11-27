import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { redact } from "@/lib/logger";
import { readV2Config } from "@/lib/v2/config";
import { detectOptOut } from "@/lib/v2/consent";
import { capUsage, costSummary } from "@/lib/v2/cost";
import { MockWhatsAppGateway } from "@/lib/v2/gateways/whatsapp";
import { buildOutboxCandidates } from "@/lib/v2/scheduler";
import { advanceSubscription } from "@/lib/v2/subscription";
import type { V2Snapshot } from "@/lib/v2/types";
import { verifyWebhookSignature } from "@/lib/v2/webhook";
import { makeSnapshot, TODAY } from "./helpers";

const config = readV2Config({
  PRODUCTION_SENDING: "true",
  ALLOWED_TEST_NUMBERS: "+2290196123456",
  TARIF_PAR_MESSAGE_XOF: "100",
});

function fullSnapshot(): V2Snapshot {
  const base = makeSnapshot();
  return {
    ...base,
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
    platformSettings: { globalSendingEnabled: true, messageRateXof: 100, graceDays: 7 },
  };
}

describe("circuit complet V2 sans envoi réel", () => {
  it("planifie un rappel, le traite avec le mock puis enregistre la livraison", async () => {
    const candidates = buildOutboxCandidates(fullSnapshot(), TODAY, config);
    expect(candidates).toHaveLength(1);

    const gateway = new MockWhatsAppGateway();
    const sent = await gateway.send({
      idempotencyKey: candidates[0].idempotencyKey,
      phoneE164: candidates[0].phoneE164,
      message: candidates[0].messageText,
      schoolName: "École Espoir",
    });
    expect(sent.ok).toBe(true);
    expect(sent.providerMessageId).toContain("mock-");

    const body = '{"provider_event_id":"event-1","status":"delivered"}';
    const signature = createHmac("sha256", "secret").update(`1764153600.${body}`).digest("hex");
    expect(
      verifyWebhookSignature(body, `t=1764153600,v1=${signature}`, "secret", 1764153600_000),
    ).toBe(true);
  });

  it("refuse tout envoi quand la production est désactivée", () => {
    const demoConfig = readV2Config({ PRODUCTION_SENDING: "false" });
    expect(buildOutboxCandidates(fullSnapshot(), TODAY, demoConfig)).toEqual([]);
  });

  it("enregistre le désabonnement, les coûts et la suspension sans données personnelles dans les journaux", () => {
    expect(detectOptOut("Merci, STOP")).toBe(true);
    expect(capUsage(80, 4, 100, 20)).toEqual({ percent: 80, alert: "warning" });
    expect(costSummary([], 100)).toEqual({ sent: 0, failed: 0, estimatedXof: 0 });
    expect(advanceSubscription(
      { subscriptionStatus: "past_due", trialEndsAt: "2026-11-10" },
      "2026-11-18",
      7,
    ).readOnly).toBe(true);
    expect(redact({ phoneE164: "+2290196123456", body: "Bonjour", schoolId: "school-1" })).toEqual({
      schoolId: "school-1",
    });
  });
});
