import { describe, expect, it } from "vitest";
import { capUsage, costSummary } from "@/lib/v2/cost";
import type { OutboxMessage } from "@/lib/v2/types";

const message = (status: OutboxMessage["status"]): OutboxMessage => ({
  id: "m1",
  schoolId: "s1",
  studentId: "u1",
  guardianId: "g1",
  installmentId: "i1",
  ruleKey: "late",
  idempotencyKey: "k1",
  scheduledFor: "2026-11-26T08:00:00.000Z",
  status,
  providerMessageId: null,
  attempts: 0,
  lastErrorCode: null,
  costEstimateXof: 100,
  messageText: "Bonjour",
  phoneE164: "+2290196123456",
  createdAt: "2026-11-26T08:00:00.000Z",
});

describe("coûts et plafonds V2", () => {
  it("compte seulement les messages envoyés, délivrés et lus", () => {
    expect(costSummary(
      [message("sent"), message("delivered"), message("read"), message("failed"), message("cancelled")],
      100,
    )).toEqual({ sent: 3, failed: 1, estimatedXof: 300 });
  });

  it("alerte à 80 % et arrête à 100 %", () => {
    expect(capUsage(80, 4, 100, 20)).toEqual({ percent: 80, alert: "warning" });
    expect(capUsage(100, 20, 100, 20)).toEqual({ percent: 100, alert: "stop" });
    expect(capUsage(20, 2, 100, 20)).toEqual({ percent: 20, alert: "none" });
  });

  it("ne divise pas par zéro et plafonne le pourcentage", () => {
    expect(capUsage(0, 0, 0, 0)).toEqual({ percent: 0, alert: "none" });
    expect(capUsage(120, 25, 100, 20).percent).toBe(125);
  });

  it("affiche non tarifé quand le tarif est à zéro", () => {
    expect(costSummary([message("sent")], 0).estimatedXof).toBe(0);
  });
});
