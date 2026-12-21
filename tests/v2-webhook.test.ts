import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "@/lib/v2/webhook";

describe("signature de webhook", () => {
  const now = 1_764_153_600;
  const body = '{"provider_event_id":"e1","status":"delivered"}';

  function sign(secret: string, timestamp = now, payload = body): string {
    return createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  }

  it("accepte une signature valide", () => {
    expect(verifyWebhookSignature(body, `t=${now},v1=${sign("secret")}`, "secret", now * 1000)).toBe(true);
  });

  it("accepte la signature FedaPay avec le schéma s", () => {
    const signature = sign("secret");
    expect(verifyWebhookSignature(body, `t=${now},s=${signature}`, "secret", now * 1000, "s")).toBe(true);
    expect(
      verifyWebhookSignature(
        body,
        `t=${now},v1=${"0".repeat(64)},s=${signature}`,
        "secret",
        now * 1000,
        "s",
      ),
    ).toBe(true);
    expect(verifyWebhookSignature(body, `t=${now},v1=${signature}`, "secret", now * 1000, "s")).toBe(false);
  });

  it("rejette une charge altérée", () => {
    expect(verifyWebhookSignature(`${body} `, `t=${now},v1=${sign("secret")}`, "secret", now * 1000)).toBe(false);
  });

  it("rejette un secret erroné", () => {
    expect(verifyWebhookSignature(body, `t=${now},v1=${sign("autre")}`, "secret", now * 1000)).toBe(false);
  });

  it("rejette un horodatage trop ancien", () => {
    expect(verifyWebhookSignature(body, `t=${now - 400},v1=${sign("secret")}`, "secret", now * 1000)).toBe(false);
  });

  it("rejette une signature mal formée", () => {
    expect(verifyWebhookSignature(body, null, "secret", now * 1000)).toBe(false);
    expect(verifyWebhookSignature(body, "v1=abc", "secret", now * 1000)).toBe(false);
    expect(verifyWebhookSignature(body, "", "", now * 1000)).toBe(false);
  });
});
