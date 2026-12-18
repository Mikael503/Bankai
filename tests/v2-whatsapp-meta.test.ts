import { afterEach, describe, expect, it, vi } from "vitest";
import { makeSnapshot, TODAY } from "./helpers";
import { readV2Config } from "@/lib/v2/config";
import {
  createWhatsAppGateway,
  mapMetaError,
  MetaCloudWhatsAppGateway,
} from "@/lib/v2/gateways/whatsapp";
import { buildMetaTemplate } from "@/lib/v2/meta-templates";
import type { OutboxMessage, V2Snapshot } from "@/lib/v2/types";

function v2Snapshot(overrides: Partial<V2Snapshot> = {}): V2Snapshot {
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
      providerTemplateName: "rappel_jour_echeance_fr_v1",
      language: "fr",
      variables: [],
      approvalStatus: "approved",
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    outbox: [],
    messageEvents: [],
    inboundMessages: [],
    consentEvents: [],
    invoices: [],
    gatewayEvents: [],
    platformSettings: { globalSendingEnabled: true, messageRateXof: 75 },
    ...overrides,
  };
}

function outboxMessage(overrides: Partial<OutboxMessage> = {}): OutboxMessage {
  return {
    id: "m1",
    schoolId: "school-1",
    studentId: "student-1",
    guardianId: "guardian-1",
    installmentId: "i-late",
    ruleKey: "due_day",
    idempotencyKey: "school-1|student-1|i-late|due_day|2026-11-25",
    scheduledFor: TODAY.toISOString(),
    status: "scheduled",
    providerMessageId: null,
    attempts: 0,
    lastErrorCode: null,
    costEstimateXof: 75,
    messageText: "Bonjour Mme Dossou, la tranche de 40 000 FCFA pour Awa Dossou (6e) est due aujourd'hui à l'école École Espoir. Merci.",
    phoneE164: "+2290196123456",
    createdAt: TODAY.toISOString(),
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("configuration WhatsApp Meta", () => {
  it("lit l'adaptateur meta, l'identifiant de numéro et la langue", () => {
    const config = readV2Config({
      WHATSAPP_ADAPTER: "meta",
      WHATSAPP_PHONE_NUMBER_ID: "123456",
      WHATSAPP_API_TOKEN: "token",
    });
    expect(config.whatsappAdapter).toBe("meta");
    expect(config.whatsappPhoneNumberId).toBe("123456");
    expect(config.whatsappTemplateLanguage).toBe("fr");
  });

  it("retombe sur mock pour un adaptateur inconnu", () => {
    expect(readV2Config({ WHATSAPP_ADAPTER: "sirens" }).whatsappAdapter).toBe("mock");
  });

  it("crée la passerelle Meta quand l'adaptateur est meta", () => {
    const gateway = createWhatsAppGateway({
      adapter: "meta",
      enabled: true,
      url: "",
      token: "token",
      phoneNumberId: "123456",
    });
    expect(gateway.key).toBe("meta");
    expect(gateway.isEnabled()).toBe(true);
  });
});

describe("passerelle Meta Cloud API", () => {
  it("refuse d'envoyer sans identifiant de numéro ou jeton", async () => {
    const gateway = new MetaCloudWhatsAppGateway(true, "", "token");
    expect(gateway.isEnabled()).toBe(false);
    const result = await gateway.send({
      idempotencyKey: "k1",
      phoneE164: "+2290196123456",
      message: "Test",
      schoolName: "École Espoir",
    });
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("provider_error");
  });

  it("envoie un modèle approuvé avec ses paramètres de corps", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ messages: [{ id: "wamid.123" }] }), { status: 200 });
    });

    const gateway = new MetaCloudWhatsAppGateway(true, "999", "secret-token");
    const result = await gateway.send({
      idempotencyKey: "k1",
      phoneE164: "+229 01 96 12 34 56",
      message: "Texte de secours",
      schoolName: "École Espoir",
      template: {
        name: "rappel_jour_echeance_fr_v1",
        language: "fr",
        bodyParameters: ["Mme Dossou", "40 000", "Awa Dossou", "6e", "École Espoir"],
      },
    });

    expect(result).toEqual({ ok: true, providerMessageId: "wamid.123" });
    expect(calls[0].url).toBe("https://graph.facebook.com/v25.0/999/messages");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer secret-token");
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.to).toBe("2290196123456");
    expect(body.type).toBe("template");
    expect(body.template.name).toBe("rappel_jour_echeance_fr_v1");
    expect(body.template.language.code).toBe("fr");
    expect(body.template.components[0].parameters[0].text).toBe("Mme Dossou");
    expect(body.template.components[0].parameters).toHaveLength(5);
  });

  it("envoie un texte libre sans modèle", async () => {
    let sentType: unknown;
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const parsed = JSON.parse(String(init.body)) as Record<string, unknown>;
      sentType = parsed.type;
      return new Response(JSON.stringify({ messages: [{ id: "wamid.456" }] }), { status: 200 });
    });

    const result = await new MetaCloudWhatsAppGateway(true, "999", "token").send({
      idempotencyKey: "k2",
      phoneE164: "+2290196123456",
      message: "Merci",
      schoolName: "École Espoir",
    });
    expect(result.ok).toBe(true);
    expect(sentType).toBe("text");
  });

  it("traduit les erreurs Meta en codes internes", async () => {
    expect(mapMetaError(400, { code: 131026 }).errorCode).toBe("no_whatsapp");
    expect(mapMetaError(400, { code: 131009 }).errorCode).toBe("invalid_number");
    expect(mapMetaError(429, {})).toMatchObject({ ok: false, errorCode: "temporary" });
    expect(mapMetaError(500, {})).toMatchObject({ ok: false, errorCode: "temporary" });
    expect(mapMetaError(400, { code: 132001 }).errorCode).toBe("provider_error");

    vi.stubGlobal("fetch", async () =>
      new Response(JSON.stringify({ error: { code: 131026, message: "Undeliverable" } }), { status: 400 }),
    );
    const result = await new MetaCloudWhatsAppGateway(true, "999", "token").send({
      idempotencyKey: "k3",
      phoneE164: "+2290196123456",
      message: "Test",
      schoolName: "École Espoir",
    });
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("no_whatsapp");
  });

  it("classe une panne réseau en erreur temporaire", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    const result = await new MetaCloudWhatsAppGateway(true, "999", "token").send({
      idempotencyKey: "k4",
      phoneE164: "+2290196123456",
      message: "Test",
      schoolName: "École Espoir",
    });
    expect(result.errorCode).toBe("temporary");
  });
});

describe("modèles Meta à partir du snapshot", () => {
  it("construit les paramètres dans l'ordre documenté", () => {
    const template = buildMetaTemplate(v2Snapshot(), outboxMessage(), TODAY);
    expect(template).toEqual({
      name: "rappel_jour_echeance_fr_v1",
      language: "fr",
      bodyParameters: ["Mme Dossou", "40 000", "Awa Dossou", "6e", "École Espoir"],
    });
  });

  it("respecte l'ordre de variables du modèle de l'école", () => {
    const snapshot = v2Snapshot();
    snapshot.templates[0].variables = ["ecole", "parent", "eleve", "classe", "montant"];
    const template = buildMetaTemplate(snapshot, outboxMessage(), TODAY);
    expect(template?.bodyParameters).toEqual([
      "École Espoir",
      "Mme Dossou",
      "Awa Dossou",
      "6e",
      "40 000",
    ]);
  });

  it("renvoie null sans modèle approuvé", () => {
    const snapshot = v2Snapshot();
    snapshot.templates[0].approvalStatus = "pending";
    expect(buildMetaTemplate(snapshot, outboxMessage(), TODAY)).toBeNull();
  });

  it("construit le modèle de reçu avec le lien public et le solde", () => {
    const snapshot = v2Snapshot({
      templates: [{
        id: "t2",
        schoolId: "school-1",
        ruleKey: "receipt",
        providerTemplateName: "recu_paiement_fr_v1",
        language: "fr",
        variables: [],
        approvalStatus: "approved",
        createdAt: "2026-01-01T00:00:00.000Z",
      }],
      payments: [{
        id: "pay-1",
        schoolId: "school-1",
        studentId: "student-1",
        paidAt: "2026-11-20",
        amountXof: 15000,
        method: "cash",
        reference: null,
        recordedBy: "u1",
        status: "valid",
        reversedOf: null,
        reversalReason: null,
        createdAt: "2026-11-20T10:00:00.000Z",
      }],
    });
    const message = outboxMessage({
      ruleKey: "receipt",
      installmentId: null,
      idempotencyKey: "receipt:pay-1",
      messageText: "École École Espoir : paiement de 15 000 FCFA reçu le 20/11/2026 pour Awa Dossou. Solde restant : 25 000 FCFA. Votre reçu : https://schoolhub-bj.vercel.app/recu/tok123. Merci.",
    });
    const template = buildMetaTemplate(snapshot, message, TODAY);
    expect(template).toEqual({
      name: "recu_paiement_fr_v1",
      language: "fr",
      bodyParameters: [
        "École Espoir",
        "15 000",
        "20/11/2026",
        "Awa Dossou",
        "25 000",
        "https://schoolhub-bj.vercel.app/recu/tok123",
      ],
    });
  });
});
