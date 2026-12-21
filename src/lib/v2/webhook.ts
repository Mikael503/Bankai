import { createHmac, timingSafeEqual } from "node:crypto";

const TOLERANCE_MS = 5 * 60_000;
const HEX_SHA256 = /^[a-f0-9]{64}$/;

/** HMAC-SHA256 sur le corps brut, avec horodatage et comparaison à temps constant. */
export function verifyWebhookSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowMs: number,
  scheme: "v1" | "s" = "v1",
): boolean {
  if (!header || !secret) return false;

  let timestamp = NaN;
  const signatures: string[] = [];
  for (const segment of header.split(",")) {
    const separator = segment.indexOf("=");
    if (separator <= 0) continue;
    const key = segment.slice(0, separator).trim();
    const value = segment.slice(separator + 1).trim();
    if (key === "t") timestamp = Number(value);
    else if (key === scheme) signatures.push(value);
  }

  if (!Number.isInteger(timestamp)) return false;
  if (Math.abs(nowMs - timestamp * 1000) > TOLERANCE_MS) return false;
  if (signatures.length === 0) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const expectedBytes = Buffer.from(expected, "utf8");
  return signatures.some(
    (received) =>
      HEX_SHA256.test(received)
      && timingSafeEqual(expectedBytes, Buffer.from(received, "utf8")),
  );
}

/**
 * Signature officielle Meta Cloud API : en-tête `X-Hub-Signature-256: sha256=<hex>`,
 * HMAC-SHA256 du corps brut avec l'App Secret Meta. Pas d'horodatage dans l'en-tête.
 */
export function verifyMetaWebhookSignature(
  rawBody: string,
  header: string | null,
  appSecret: string,
): boolean {
  if (!header || !appSecret) return false;
  const prefix = "sha256=";
  if (!header.startsWith(prefix)) return false;
  const received = header.slice(prefix.length).trim().toLowerCase();
  if (!HEX_SHA256.test(received)) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  return timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(received, "utf8"));
}
