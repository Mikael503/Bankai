import { describe, expect, it } from "vitest";
import { makeSnapshot, TODAY } from "./helpers";
import { readV2Config } from "@/lib/v2/config";
import {
  evaluateReceiptSending,
  evaluateSending,
  hourInTimeZone,
  isQuietHour,
} from "@/lib/v2/sending-policy";
import type { ReminderCandidate } from "@/lib/domain/reminders";
import type { V2Snapshot } from "@/lib/v2/types";

const config = readV2Config({
  PRODUCTION_SENDING: "true",
  ALLOWED_TEST_NUMBERS: "+2290196123456",
});

const candidate: ReminderCandidate = {
  studentId: "student-1",
  studentName: "Awa Dossou",
  className: "6e",
  guardianName: "Mme Dossou",
  guardianPhoneE164: "+2290196123456",
  installmentId: "i-late",
  dueDate: "2026-11-25",
  ruleKey: "late",
  amountXof: 40000,
  messageText: "Bonjour",
  blockedReason: null,
};

function snapshot(overrides: Partial<V2Snapshot> = {}): V2Snapshot {
  const base = makeSnapshot();
  return {
    ...base,
    // Les règles testées ci-dessous concernent une école active : l'essai est
    // couvert par un test dédié.
    school: { ...base.school, subscriptionStatus: "active", trialEndsAt: null },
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
    platformSettings: { globalSendingEnabled: true, messageRateXof: 0 },
    ...overrides,
  };
}

describe("politique d'envoi V2", () => {
  it("détecte les heures calmes y compris lors d'un chevauchement de minuit", () => {
    expect(isQuietHour(21, 20, 7)).toBe(true);
    expect(isQuietHour(3, 20, 7)).toBe(true);
    expect(isQuietHour(8, 20, 7)).toBe(false);
    expect(hourInTimeZone(TODAY, "Africa/Porto-Novo")).toBe(13);
  });

  it("autorise un envoi conforme", () => {
    expect(evaluateSending(snapshot(), candidate, TODAY, config)).toEqual({ ok: true });
  });

  it("n'exige aucun accord préalable : le numéro suffit", () => {
    expect(evaluateSending(snapshot({ consentEvents: [] }), candidate, TODAY, config))
      .toEqual({ ok: true });
  });

  it("bloque la nuit", () => {
    const night = new Date("2026-11-25T23:30:00.000Z");
    const result = evaluateSending(snapshot(), candidate, night, config);
    expect(result).toMatchObject({ ok: false, code: "quiet_hours" });
  });

  it("bloque sans modèle approuvé", () => {
    expect(evaluateSending(snapshot({ templates: [] }), candidate, TODAY, config))
      .toMatchObject({ ok: false, code: "template_not_approved" });
  });

  it("bloque après un désabonnement", () => {
    const withdrawn = snapshot({
      consentEvents: [{
        id: "c2",
        schoolId: "school-1",
        guardianId: "guardian-1",
        action: "withdrawn",
        source: "inbound",
        recordedBy: "system",
        createdAt: "2026-02-01T00:00:00.000Z",
      }],
    });
    expect(evaluateSending(withdrawn, candidate, TODAY, config))
      .toMatchObject({ ok: false, code: "consent_missing" });
  });

  it("bloque quand l'interrupteur global ou celui de l'école est coupé", () => {
    expect(evaluateSending(snapshot({
      platformSettings: { globalSendingEnabled: false, messageRateXof: 0 },
    }), candidate, TODAY, config)).toMatchObject({ ok: false, code: "global_disabled" });
    expect(evaluateSending(snapshot({
      messagingSettings: { ...snapshot().messagingSettings, autoEnabled: false },
    }), candidate, TODAY, config)).toMatchObject({ ok: false, code: "school_disabled" });
  });

  it("bloque quand l'envoi réel n'est pas autorisé", () => {
    const disabled = readV2Config({});
    expect(evaluateSending(snapshot(), candidate, TODAY, disabled))
      .toMatchObject({ ok: false, code: "sending_disabled" });
  });

  it("bloque quand le plafond est atteint ou la clé existe déjà", () => {
    const atCap = snapshot({
      messagingSettings: { ...snapshot().messagingSettings, dailyCap: 1 },
      outbox: [{
        id: "m1",
        schoolId: "school-1",
        studentId: "student-1",
        guardianId: "guardian-1",
        installmentId: "i-late",
        ruleKey: "late",
        idempotencyKey: "old",
        scheduledFor: "2026-11-25T07:00:00.000Z",
        status: "sent",
        providerMessageId: null,
        attempts: 0,
        lastErrorCode: null,
        costEstimateXof: 0,
        messageText: "Bonjour",
        phoneE164: "+2290196123456",
        createdAt: "2026-11-25T07:00:00.000Z",
      }],
    });
    expect(evaluateSending(atCap, candidate, TODAY, config))
      .toMatchObject({ ok: false, code: "cap_reached" });
    const withDuplicate = snapshot({
      outbox: [{
        id: "m2",
        schoolId: "school-1",
        studentId: "student-1",
        guardianId: "guardian-1",
        installmentId: "i-late",
        ruleKey: "late",
        idempotencyKey: "deja|envoye",
        scheduledFor: "2026-11-24T07:00:00.000Z",
        status: "sent",
        providerMessageId: null,
        attempts: 0,
        lastErrorCode: null,
        costEstimateXof: 0,
        messageText: "Bonjour",
        phoneE164: "+2290196123456",
        createdAt: "2026-11-24T07:00:00.000Z",
      }],
    });
    expect(evaluateSending(withDuplicate, candidate, TODAY, config, "deja|envoye"))
      .toMatchObject({ ok: false, code: "duplicate" });
  });

  it("bloque un montant nul", () => {
    expect(evaluateSending(snapshot(), { ...candidate, amountXof: 0 }, TODAY, config))
      .toMatchObject({ ok: false, code: "no_amount_due" });
  });

  it("bloque toute relance pendant l'essai gratuit", () => {
    const trial = snapshot({
      school: {
        ...makeSnapshot().school,
        subscriptionStatus: "trial",
        trialEndsAt: "2026-12-31",
      },
    });
    expect(evaluateSending(trial, candidate, TODAY, config)).toMatchObject({
      ok: false,
      code: "reminders_not_in_trial",
    });
  });
});

describe("politique d'envoi des reçus", () => {
  const receiptMessage = { phoneE164: "+2290196123456", studentId: "student-1" };

  it("autorise un reçu transactionnel même pendant l'essai", () => {
    const trial = snapshot({
      school: {
        ...makeSnapshot().school,
        subscriptionStatus: "trial",
        trialEndsAt: "2026-12-31",
      },
    });
    expect(evaluateReceiptSending(trial, receiptMessage, TODAY, config)).toEqual({ ok: true });
  });

  it("ne dépend pas des heures calmes ni du modèle approuvé", () => {
    const night = new Date("2026-11-25T23:30:00.000Z");
    expect(evaluateReceiptSending(snapshot({ templates: [] }), receiptMessage, night, config))
      .toEqual({ ok: true });
  });

  it("exige un numéro valide et bloque un parent désinscrit", () => {
    expect(evaluateReceiptSending(snapshot(), { ...receiptMessage, phoneE164: "" }, TODAY, config))
      .toMatchObject({ ok: false, code: "invalid_number" });

    const withdrawn = snapshot({
      consentEvents: [{
        id: "c2",
        schoolId: "school-1",
        guardianId: "guardian-1",
        action: "withdrawn",
        source: "inbound",
        recordedBy: "system",
        createdAt: "2026-02-01T00:00:00.000Z",
      }],
    });
    expect(evaluateReceiptSending(withdrawn, receiptMessage, TODAY, config))
      .toMatchObject({ ok: false, code: "consent_missing" });
  });

  it("respecte les plafonds d'envoi", () => {
    const atCap = snapshot({
      messagingSettings: { ...snapshot().messagingSettings, dailyCap: 1 },
      outbox: [{
        id: "m1",
        schoolId: "school-1",
        studentId: "student-1",
        guardianId: "guardian-1",
        installmentId: null,
        ruleKey: "receipt",
        idempotencyKey: "receipt:ancien",
        scheduledFor: "2026-11-25T07:00:00.000Z",
        status: "sent",
        providerMessageId: null,
        attempts: 0,
        lastErrorCode: null,
        costEstimateXof: 0,
        messageText: "Reçu",
        phoneE164: "+2290196123456",
        createdAt: "2026-11-25T07:00:00.000Z",
      }],
    });
    expect(evaluateReceiptSending(atCap, receiptMessage, TODAY, config))
      .toMatchObject({ ok: false, code: "cap_reached" });
  });

  it("coupe les reçus d'une école suspendue ou d'une plateforme désactivée", () => {
    const suspended = snapshot({
      school: { ...makeSnapshot().school, subscriptionStatus: "suspended" },
    });
    expect(evaluateReceiptSending(suspended, receiptMessage, TODAY, config))
      .toMatchObject({ ok: false, code: "subscription_inactive" });

    const httpConfig = readV2Config({ PRODUCTION_SENDING: "true", WHATSAPP_ADAPTER: "http" });
    const globalOff = snapshot({
      platformSettings: { globalSendingEnabled: false, messageRateXof: 0 },
    });
    expect(evaluateReceiptSending(globalOff, receiptMessage, TODAY, httpConfig))
      .toMatchObject({ ok: false, code: "global_disabled" });
  });
});
