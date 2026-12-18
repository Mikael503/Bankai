import { mapMetaError, type GatewayErrorCode } from "./gateways/whatsapp";

export type MetaDeliveryEventType = "sent" | "delivered" | "read" | "failed";

export interface MetaDeliveryEvent {
  providerEventId: string;
  providerMessageId: string;
  event: MetaDeliveryEventType;
  errorCode?: GatewayErrorCode;
}

export interface MetaInboundEvent {
  providerEventId: string;
  phoneDigits: string;
  body: string;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

/** Les payloads Meta commencent toujours par `object` + `entry[]` (et non par nos champs internes). */
export function isMetaWebhookPayload(body: unknown): boolean {
  return isRecord(body) && Array.isArray(body.entry) && typeof body.object === "string";
}

function changesOf(body: unknown): UnknownRecord[] {
  if (!isMetaWebhookPayload(body)) return [];
  const changes: UnknownRecord[] = [];
  for (const entry of (body as UnknownRecord).entry as unknown[]) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) continue;
    for (const change of entry.changes) {
      if (!isRecord(change)) continue;
      if (isRecord(change.value)) changes.push(change.value);
    }
  }
  return changes;
}

const DELIVERY_STATUSES: ReadonlySet<string> = new Set(["sent", "delivered", "read", "failed"]);

/** Extrait les événements de statut des webhooks `messages` de Meta. */
export function parseMetaStatusEvents(body: unknown): MetaDeliveryEvent[] {
  const events: MetaDeliveryEvent[] = [];
  for (const value of changesOf(body)) {
    if (!Array.isArray(value.statuses)) continue;
    for (const status of value.statuses) {
      if (!isRecord(status)) continue;
      const providerMessageId = asString(status.id);
      const event = asString(status.status);
      if (!providerMessageId || !event || !DELIVERY_STATUSES.has(event)) continue;
      const timestamp = asString(status.timestamp) ?? "";
      const mapped = event as MetaDeliveryEventType;
      let errorCode: GatewayErrorCode | undefined;
      if (mapped === "failed" && Array.isArray(status.errors) && status.errors.length > 0) {
        const first = status.errors[0];
        if (isRecord(first) && typeof first.code === "number") {
          errorCode = mapMetaError(400, { code: first.code }).errorCode;
        }
      }
      events.push({
        providerEventId: `${providerMessageId}:${mapped}:${timestamp}`,
        providerMessageId,
        event: mapped,
        errorCode: errorCode ?? (mapped === "failed" ? "provider_error" : undefined),
      });
    }
  }
  return events;
}

function inboundBody(message: UnknownRecord): string | null {
  if (isRecord(message.text)) {
    return asString(message.text.body);
  }
  if (isRecord(message.button)) {
    return asString(message.button.text) ?? asString(message.button.payload);
  }
  if (isRecord(message.interactive)) {
    if (isRecord(message.interactive.button_reply)) {
      return asString(message.interactive.button_reply.title)
        ?? asString(message.interactive.button_reply.id);
    }
    if (isRecord(message.interactive.list_reply)) {
      return asString(message.interactive.list_reply.title)
        ?? asString(message.interactive.list_reply.id);
    }
  }
  return null;
}

/** Extrait les messages entrants (réponses parents, dont `STOP`) des webhooks Meta. */
export function parseMetaInboundMessages(body: unknown): MetaInboundEvent[] {
  const events: MetaInboundEvent[] = [];
  for (const value of changesOf(body)) {
    if (!Array.isArray(value.messages)) continue;
    for (const message of value.messages) {
      if (!isRecord(message)) continue;
      const providerEventId = asString(message.id);
      const from = asString(message.from);
      const text = inboundBody(message);
      if (!providerEventId || !from || !text) continue;
      const phoneDigits = from.replace(/\D/g, "");
      if (phoneDigits.length < 8) continue;
      events.push({
        providerEventId,
        phoneDigits,
        body: text.slice(0, 2000),
      });
    }
  }
  return events;
}

/** Compare un numéro E.164 stocké et un `from` Meta (chiffres uniquement). */
export function phoneMatchesDigits(phoneE164: string | null, digits: string): boolean {
  if (!phoneE164) return false;
  const stored = phoneE164.replace(/\D/g, "");
  if (stored.length < 8) return false;
  return stored === digits || stored.endsWith(digits) || digits.endsWith(stored);
}
