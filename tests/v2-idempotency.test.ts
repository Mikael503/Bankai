import { describe, expect, it } from "vitest";
import { makeIdempotencyKey } from "@/lib/v2/idempotency";

describe("clé d'idempotence V2", () => {
  const input = {
    schoolId: "s1",
    studentId: "u1",
    installmentId: "i1",
    ruleKey: "late" as const,
    date: "2026-11-26",
  };

  it("est stable pour une même entrée", () => {
    expect(makeIdempotencyKey(input)).toBe(makeIdempotencyKey(input));
  });

  it("distingue les règles, les dates et les écoles", () => {
    expect(makeIdempotencyKey(input)).not.toBe(makeIdempotencyKey({ ...input, ruleKey: "due_day" }));
    expect(makeIdempotencyKey(input)).not.toBe(makeIdempotencyKey({ ...input, date: "2026-11-27" }));
    expect(makeIdempotencyKey(input)).not.toBe(makeIdempotencyKey({ ...input, schoolId: "s2" }));
  });

  it("produit une clé lisible sans séparateur ambigu", () => {
    expect(makeIdempotencyKey(input)).toBe("s1|u1|i1|late|2026-11-26");
  });
});
