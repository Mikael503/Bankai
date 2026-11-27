import { describe, expect, it } from "vitest";
import { makeSnapshot, TODAY } from "./helpers";
import { readV2Config } from "@/lib/v2/config";
import { buildOutboxCandidates, buildPreview, runDailyScheduler } from "@/lib/v2/scheduler";
import type { V2Snapshot } from "@/lib/v2/types";

const config = readV2Config({
  PRODUCTION_SENDING: "true",
  ALLOWED_TEST_NUMBERS: "+2290196123456",
  TARIF_PAR_MESSAGE_XOF: "75",
});

function snapshot(): V2Snapshot {
  const base = makeSnapshot({
    installments: [{
      id: "i-late",
      schoolId: "school-1",
      studentId: "student-1",
      label: "Tranche 1",
      dueDate: "2026-11-25",
      amountXof: 40000,
      position: 1,
    }],
  });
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
      ruleKey: "due_day",
      providerTemplateName: "due_day_fr_v1",
      language: "fr",
      variables: [],
      approvalStatus: "approved",
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    outbox: [],
    messageEvents: [],
    inboundMessages: [],
    consentEvents: [{
      id: "c1",
      schoolId: base.school.id,
      guardianId: "guardian-1",
      action: "granted",
      source: "form",
      recordedBy: "director-1",
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    invoices: [],
    gatewayEvents: [],
    platformSettings: { globalSendingEnabled: true, messageRateXof: 75 },
  };
}

describe("planificateur V2", () => {
  it("construit un candidat avec la date civile de Porto-Novo et le coût configuré", () => {
    const candidates = buildOutboxCandidates(snapshot(), TODAY, config);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].idempotencyKey).toBe("school-1|student-1|i-late|due_day|2026-11-25");
    expect(candidates[0].costEstimateXof).toBe(75);
    expect(candidates[0].ruleKey).toBe("due_day");
  });

  it("ne construit aucun candidat quand l'envoi réel est désactivé", () => {
    expect(buildOutboxCandidates(snapshot(), TODAY, readV2Config({}))).toEqual([]);
  });

  it("l'aperçu affiche les candidats bloqués avec une raison en français", () => {
    const preview = buildPreview(snapshot(), TODAY, readV2Config({}));
    expect(preview).toHaveLength(1);
    expect(preview[0].decision.ok).toBe(false);
    if (!preview[0].decision.ok) {
      expect(preview[0].decision.reason).toBe("Envoi réel désactivé.");
    }
  });

  it("ne crée pas de doublon lors de deux exécutions sur toutes les écoles", async () => {
    const calls: string[] = [];
    const seen = new Set<string>();
    const repository = {
      listSchoolIds: async () => ["school-1"],
      getV2Snapshot: async () => snapshot(),
      insertOutbox: async (message: { idempotencyKey: string }) => {
        calls.push(message.idempotencyKey);
        if (seen.has(message.idempotencyKey)) return false;
        seen.add(message.idempotencyKey);
        return true;
      },
      purgeExpired: async () => ({ messages: 0, events: 0, consents: 0 }),
    };

    const first = await runDailyScheduler(repository as never, config, TODAY);
    const second = await runDailyScheduler(repository as never, config, TODAY);

    expect(first).toEqual({
      inserted: 1,
      skipped: 0,
      purged: { messages: 0, events: 0, consents: 0 },
    });
    expect(second).toEqual({
      inserted: 0,
      skipped: 1,
      purged: { messages: 0, events: 0, consents: 0 },
    });
    expect(calls).toHaveLength(2);
    expect(seen.size).toBe(1);
  });
});
