import { describe, expect, it } from "vitest";
import {
  DUMMY_PARENT_CODE_HASH,
  PARENT_CODE_ALPHABET,
  PARENT_CODE_LENGTH,
  PARENT_LOCK_MINUTES,
  PARENT_MAX_FAILED_ATTEMPTS,
  generateParentCode,
  hashParentCode,
  isParentCodeFormat,
  nextParentFailure,
  normalizeParentCode,
  parentAccessLocked,
  parentCodeFingerprint,
  resetParentFailures,
  verifyParentCode,
} from "@/lib/parent/code";

describe("code d'accès parent", () => {
  it("génère 8 caractères sans 0, O, 1, I ni L", () => {
    for (let index = 0; index < 200; index += 1) {
      const code = generateParentCode();
      expect(code).toHaveLength(PARENT_CODE_LENGTH);
      expect(isParentCodeFormat(code)).toBe(true);
      for (const char of code) {
        expect(PARENT_CODE_ALPHABET).toContain(char);
      }
      expect(code).not.toMatch(/[01OIL]/);
    }
  });

  it("ne réutilise pas le même code sur un grand tirage", () => {
    const codes = new Set<string>();
    for (let index = 0; index < 2_000; index += 1) {
      codes.add(generateParentCode());
    }
    expect(codes.size).toBe(2_000);
  });

  it("conserve le code uniquement sous forme hachée avec sel", () => {
    const code = "ABCD2345";
    const first = hashParentCode(code);
    const second = hashParentCode(code);
    expect(first).not.toContain(code);
    expect(first.startsWith("scrypt$")).toBe(true);
    expect(first).not.toBe(second);
    expect(verifyParentCode(code, first)).toBe(true);
    expect(verifyParentCode(code, second)).toBe(true);
  });

  it("refuse un mauvais code, un hachage malformé et le hachage factice", () => {
    const stored = hashParentCode("ABCD2345");
    expect(verifyParentCode("ABCD2346", stored)).toBe(false);
    expect(verifyParentCode("ABCD2345", "n'importe quoi")).toBe(false);
    expect(verifyParentCode("ABCD2345", DUMMY_PARENT_CODE_HASH)).toBe(false);
  });

  it("normalise la saisie du parent", () => {
    expect(normalizeParentCode(" abcd-2345 ")).toBe("ABCD2345");
    expect(isParentCodeFormat(normalizeParentCode("abcd 2345"))).toBe(true);
    expect(isParentCodeFormat("ABCD234")).toBe(false);
    expect(isParentCodeFormat("ABCD0234")).toBe(false);
    expect(isParentCodeFormat("ABCD234O")).toBe(false);
  });

  it("produit une empreinte stable et propre au secret", () => {
    const a = parentCodeFingerprint("ABCD2345", "secret-1");
    const b = parentCodeFingerprint("ABCD2345", "secret-1");
    const c = parentCodeFingerprint("ABCD2345", "secret-2");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toHaveLength(64);
  });

  it("verrouille 15 minutes après 5 échecs, puis libère l'accès", () => {
    const now = new Date("2026-12-15T10:00:00.000Z");
    let failedAttempts = 0;
    for (let index = 0; index < PARENT_MAX_FAILED_ATTEMPTS - 1; index += 1) {
      const next = nextParentFailure({ failedAttempts, now });
      expect(next.lockedUntil).toBeNull();
      failedAttempts = next.failedAttempts;
    }
    expect(failedAttempts).toBe(4);
    const locked = nextParentFailure({ failedAttempts, now });
    expect(locked.failedAttempts).toBe(PARENT_MAX_FAILED_ATTEMPTS);
    expect(locked.lockedUntil).toBe("2026-12-15T10:15:00.000Z");
    expect(parentAccessLocked(locked.lockedUntil, now)).toBe(true);
    expect(parentAccessLocked(locked.lockedUntil, new Date("2026-12-15T10:15:01.000Z"))).toBe(false);
    expect(PARENT_LOCK_MINUTES).toBe(15);
  });

  it("remet le compteur à zéro après une réussite", () => {
    expect(resetParentFailures()).toEqual({ failedAttempts: 0, lockedUntil: null });
  });
});
