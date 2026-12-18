import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyMetaWebhookSignature } from "@/lib/v2/webhook";
import {
  isMetaWebhookPayload,
  parseMetaInboundMessages,
  parseMetaStatusEvents,
  phoneMatchesDigits,
} from "@/lib/v2/meta-webhooks";

function metaSign(secret: string, payload: string): string {
  return `sha256=${createHmac("sha256", secret).update(payload, "utf8").digest("hex")}`;
}

describe("signature Meta X-Hub-Signature-256", () => {
  const secret = "app-secret";
  const body = '{"object":"whatsapp_business_account","entry":[]}';

  it("accepte une signature sha256 valide", () => {
    expect(verifyMetaWebhookSignature(body, metaSign(secret, body), secret)).toBe(true);
  });

  it("rejette une altération, un mauvais secret ou un format invalide", () => {
    expect(verifyMetaWebhookSignature(`${body} `, metaSign(secret, body), secret)).toBe(false);
    expect(verifyMetaWebhookSignature(body, metaSign("autre", body), secret)).toBe(false);
    expect(verifyMetaWebhookSignature(body, "v1=abc", secret)).toBe(false);
    expect(verifyMetaWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyMetaWebhookSignature(body, metaSign(secret, body), "")).toBe(false);
  });
});

describe("payloads webhook Meta", () => {
  const statusPayload = {
    object: "whatsapp_business_account",
    entry: [{
      id: "2149964468973708",
      changes: [{
        field: "messages",
        value: {
          messaging_product: "whatsapp",
          statuses: [
            { id: "wamid.1", status: "delivered", timestamp: "1766153600" },
            {
              id: "wamid.2",
              status: "failed",
              timestamp: "1766153601",
              errors: [{ code: 131026, title: "Message undeliverable" }],
            },
          ],
        },
      }],
    }],
  };

  it("reconnaît un payload Meta et ignore les nôtres", () => {
    expect(isMetaWebhookPayload(statusPayload)).toBe(true);
    expect(isMetaWebhookPayload({ provider_event_id: "e1" })).toBe(false);
    expect(isMetaWebhookPayload(null)).toBe(false);
  });

  it("extrait les statuts et traduit les erreurs", () => {
    const events = parseMetaStatusEvents(statusPayload);
    expect(events).toEqual([
      {
        providerEventId: "wamid.1:delivered:1766153600",
        providerMessageId: "wamid.1",
        event: "delivered",
        errorCode: undefined,
      },
      {
        providerEventId: "wamid.2:failed:1766153601",
        providerMessageId: "wamid.2",
        event: "failed",
        errorCode: "no_whatsapp",
      },
    ]);
  });

  it("extrait les réponses des parents, y compris STOP", () => {
    const inbound = {
      object: "whatsapp_business_account",
      entry: [{
        changes: [{
          field: "messages",
          value: {
            messages: [
              { id: "wamid.a", from: "2290196123456", type: "text", text: { body: "STOP" } },
              {
                id: "wamid.b",
                from: "2290196123456",
                type: "interactive",
                interactive: { button_reply: { id: "arrêt", title: "Arrêter les rappels" } },
              },
              { id: "wamid.c", from: "2290196123456", type: "image" },
            ],
          },
        }],
      }],
    };
    expect(parseMetaInboundMessages(inbound)).toEqual([
      { providerEventId: "wamid.a", phoneDigits: "2290196123456", body: "STOP" },
      { providerEventId: "wamid.b", phoneDigits: "2290196123456", body: "Arrêter les rappels" },
    ]);
  });

  it("associe un numéro béninois stocké au from Meta", () => {
    expect(phoneMatchesDigits("+2290196123456", "2290196123456")).toBe(true);
    expect(phoneMatchesDigits("+2290196123456", "2290196000000")).toBe(false);
    expect(phoneMatchesDigits(null, "2290196123456")).toBe(false);
  });
});
