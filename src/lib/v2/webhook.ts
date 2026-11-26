import { createHmac, timingSafeEqual } from "node:crypto";

const TOLERANCE_MS = 5 * 60_000;
const HEX_SHA256 = /^[a-f0-9]{64}$/;

/** HMAC-SHA256 sur le corps brut, avec horodatage et comparaison à temps constant. */
export function verifyWebhookSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowMs: number,
): boolean {
  if (!header || !secret) return false;

  const parts: Record<string, string> = {};
  for (const segment of header.split(",")) {
    const separator = segment.indexOf("=");
    if (separator > 0) {
      parts[segment.slice(0, separator).trim()] = segment.slice(separator + 1).trim();
    }
  }

  const timestamp = Number(parts.t);
  const received = parts.v1 ?? "";
  if (!Number.isInteger(timestamp)) return false;
  if (Math.abs(nowMs - timestamp * 1000) > TOLERANCE_MS) return false;
  if (!HEX_SHA256.test(received)) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(received, "utf8"));
}
