import { describe, expect, it } from "vitest";
import { nextAttempt } from "@/lib/v2/delivery";

const base = {
  status: "failed",
  attempts: 1,
  scheduledFor: "2026-11-26T08:00:00.000Z",
};

describe("nouvelles tentatives", () => {
  it("retente trois fois puis s'arrête", () => {
    expect(nextAttempt({ ...base, attempts: 0 }, "temporary").attempts).toBe(1);
    expect(nextAttempt(base, "temporary").attempts).toBe(2);
    expect(nextAttempt({ ...base, attempts: 2 }, "temporary").attempts).toBe(3);
    expect(nextAttempt({ ...base, attempts: 3 }, "temporary").status).toBe("failed");
    expect(nextAttempt({ ...base, attempts: 3 }, "temporary").retryAt).toBeNull();
  });

  it("ne retente pas une erreur définitive", () => {
    expect(nextAttempt(base, "invalid_number")).toEqual({
      status: "failed",
      attempts: 1,
      retryAt: null,
    });
    expect(nextAttempt(base, "no_whatsapp").status).toBe("failed");
    expect(nextAttempt(base, "consent_missing").status).toBe("failed");
  });

  it("propose une attente croissante", () => {
    const first = nextAttempt({ ...base, attempts: 0 }, "temporary");
    const second = nextAttempt(base, "temporary");
    expect(Date.parse(first.retryAt!)).toBeLessThan(Date.parse(second.retryAt!));
  });
});
