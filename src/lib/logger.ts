/**
 * Journaux structurés sans donnée personnelle : numéros, contenus de messages
 * et secrets sont supprimés avant l'écriture.
 */

const SENSITIVE_KEYS = new Set([
  "body",
  "rawBody",
  "rawPayload",
  "message",
  "messageText",
  "phone",
  "phoneE164",
  "phoneRaw",
  "phone_e164",
  "password",
  "token",
  "apiKey",
  "api_key",
  "secret",
  "webhookSignature",
]);

const PHONE_PATTERN = /\+?\d[\d\s().-]{7,}\d/g;

export function redact(value: unknown): unknown {
  if (typeof value === "string") return value.replace(PHONE_PATTERN, "[numero masque]");
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !SENSITIVE_KEYS.has(key))
        .map(([key, item]) => [key, redact(item)]),
    );
  }
  return value;
}

export function logStructured(
  level: "info" | "warn" | "error",
  event: string,
  details: Record<string, unknown>,
): void {
  const line = JSON.stringify({
    level,
    event,
    at: new Date().toISOString(),
    details: redact(details),
  });
  if (level === "error") console.error(line);
  else console.log(line);
}
