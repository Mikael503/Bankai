import { describe, expect, it } from "vitest";
import { verifyParentSession, signParentSession, parentAccessVersion } from "@/lib/parent/session";

const secret = "secret-de-test-suffisamment-long";
const base = {
  accessId: "access-1",
  schoolId: "school-1",
  guardianId: "guardian-1",
  phoneE164: "+2290196123456",
  version: "V1",
};

describe("session parent signée", () => {
  it("signe et relit une session valide", () => {
    const token = signParentSession(base, secret, { nowMs: 1_000, days: 14 });
    expect(token).toBeTruthy();
    const decoded = verifyParentSession(token, secret, 1_001);
    expect(decoded).toEqual({ ...base, expiresAt: 1_000 + 14 * 86_400_000 });
  });

  it("refuse une charge modifiée", () => {
    const token = signParentSession(base, secret, { nowMs: 1_000, days: 14 })!;
    const [payload, signature] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), s: "school-2" }),
    ).toString("base64url");
    expect(verifyParentSession(`${forgedPayload}.${signature}`, secret, 1_001)).toBeNull();
  });

  it("refuse une signature falsifiée ou tronquée", () => {
    const token = signParentSession(base, secret, { nowMs: 1_000, days: 14 })!;
    const [payload, signature] = token.split(".");
    const flipped = signature.slice(0, -1) + (signature.endsWith("a") ? "b" : "a");
    expect(verifyParentSession(`${payload}.${flipped}`, secret, 1_001)).toBeNull();
    expect(verifyParentSession(`${payload}.`, secret, 1_001)).toBeNull();
    expect(verifyParentSession(token, "autre-secret", 1_001)).toBeNull();
  });

  it("refuse une session expirée", () => {
    const token = signParentSession(base, secret, { nowMs: 1_000, days: 1 })!;
    expect(verifyParentSession(token, secret, 1_000 + 86_400_000 + 1)).toBeNull();
  });

  it("refuse de signer ou de vérifier sans secret", () => {
    expect(signParentSession(base, "", { nowMs: 1_000, days: 14 })).toBeNull();
    expect(signParentSession(base, "   ", { nowMs: 1_000, days: 14 })).toBeNull();
    const token = signParentSession(base, secret, { nowMs: 1_000, days: 14 })!;
    expect(verifyParentSession(token, "", 1_001)).toBeNull();
  });

  it("refuse un jeton vide ou mal formé", () => {
    expect(verifyParentSession(null, secret, 1_000)).toBeNull();
    expect(verifyParentSession("sans-point", secret, 1_000)).toBeNull();
    expect(verifyParentSession("a.b.c", secret, 1_000)).toBeNull();
  });

  it("dérive une version propre au hachage du code", () => {
    const a = parentAccessVersion("scrypt$hash-1", secret);
    const b = parentAccessVersion("scrypt$hash-2", secret);
    expect(a).not.toBe(b);
    expect(parentAccessVersion("scrypt$hash-1", secret)).toBe(a);
    expect(parentAccessVersion("scrypt$hash-1", "autre-secret")).not.toBe(a);
    expect(a).not.toContain("hash-1");
  });
});
