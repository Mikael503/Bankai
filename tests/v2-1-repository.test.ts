import { describe, expect, it } from "vitest";
import { normalizeAuditUserId } from "@/lib/v2/repository";

describe("appendAudit", () => {
  it("mappe l'utilisateur système sur NULL au lieu de la chaîne 'system'", () => {
    expect(normalizeAuditUserId("system")).toBeNull();
  });

  it("conserve un identifiant utilisateur réel", () => {
    const userId = "22222222-2222-4222-8222-222222222222";
    expect(normalizeAuditUserId(userId)).toBe(userId);
  });
});
