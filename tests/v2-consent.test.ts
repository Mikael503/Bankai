import { describe, expect, it } from "vitest";
import { makeSnapshot } from "./helpers";
import { readV2Config } from "@/lib/v2/config";
import { applyConsentChange, detectOptOut } from "@/lib/v2/consent";
import { evaluateSending } from "@/lib/v2/sending-policy";
import type { V2Snapshot } from "@/lib/v2/types";

function v2Snapshot(consentEvents: V2Snapshot["consentEvents"] = []): V2Snapshot {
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
      id: "t1",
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
    consentEvents,
    invoices: [],
    gatewayEvents: [],
    platformSettings: { globalSendingEnabled: true, messageRateXof: 0 },
  };
}

const candidate = {
  studentId: "student-1",
  studentName: "Awa Dossou",
  className: "6e",
  guardianName: "Mme Dossou",
  guardianPhoneE164: "+2290196123456",
  installmentId: "i-late",
  dueDate: "2026-11-18",
  ruleKey: "late" as const,
  amountXof: 40000,
  messageText: "Bonjour",
  blockedReason: null,
};

describe("désabonnement et consentement V2", () => {
  it("reconnaît les mots-clés en cas variable et sans accents", () => {
    for (const word of ["STOP", "stop", "Arret", "ARRÊT", "desabonner", "Désabonnez-moi"]) {
      expect(detectOptOut(`Merci, ${word}`)).toBe(true);
    }
    expect(detectOptOut("Merci, bonne journée")).toBe(false);
    expect(detectOptOut("Je stoppe les rappels pour une autre raison")).toBe(false);
  });

  it("enregistre un consentement et met à jour le parent", () => {
    const now = new Date("2026-11-25T12:00:00.000Z");
    const next = applyConsentChange(v2Snapshot([]), "guardian-1", "granted", "staff", "director-1", now);
    expect(next.guardians[0].whatsappConsent).toBe(true);
    expect(next.guardians[0].consentDate).toBe("2026-11-25");
    expect(next.consentEvents).toHaveLength(1);
    expect(next.consentEvents[0]).toMatchObject({
      guardianId: "guardian-1",
      action: "granted",
      source: "staff",
      recordedBy: "director-1",
    });
  });

  it("retire le consentement et bloque tout envoi ultérieur", () => {
    const granted = applyConsentChange(
      v2Snapshot([]),
      "guardian-1",
      "granted",
      "form",
      "director-1",
      new Date("2026-11-20T12:00:00.000Z"),
    );
    const withdrawn = applyConsentChange(
      granted,
      "guardian-1",
      "withdrawn",
      "inbound",
      "system",
      new Date("2026-11-25T12:00:00.000Z"),
    );

    expect(withdrawn.guardians[0].whatsappConsent).toBe(false);
    expect(withdrawn.guardians[0].consentDate).toBeNull();
    expect(withdrawn.consentEvents.map((event) => event.action)).toEqual(["granted", "withdrawn"]);

    const config = readV2Config({ PRODUCTION_SENDING: "true", ALLOWED_TEST_NUMBERS: "+2290196123456" });
    expect(evaluateSending(withdrawn, candidate, new Date("2026-11-25T12:00:00.000Z"), config))
      .toMatchObject({ ok: false, code: "consent_missing" });
  });
});
