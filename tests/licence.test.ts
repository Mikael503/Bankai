import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  licenceMilestones,
  maintenanceDueAtFromPayment,
  trialEndsAtFromConfirmation,
  trialStage,
} from "@/lib/v2/licence";

describe("licence et essai", () => {
  it("calcule la fin d'essai depuis la confirmation, pas depuis la création", () => {
    expect(trialEndsAtFromConfirmation("2026-12-01")).toBe("2026-12-31");
    expect(trialEndsAtFromConfirmation("2026-12-01T18:30:00.000Z")).toBe("2026-12-31");
    expect(trialEndsAtFromConfirmation("2026-12-01", 30)).not.toBe("2026-11-30");
  });

  it("ajoute des jours civils sans dérive de fuseau", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(daysBetween("2026-12-01", "2026-12-31")).toBe(30);
    expect(daysBetween("2026-12-31", "2026-12-01")).toBe(-30);
  });

  it("fixe la maintenance à un an après le paiement", () => {
    expect(maintenanceDueAtFromPayment("2026-12-01")).toBe("2027-12-01");
    expect(maintenanceDueAtFromPayment("2026-01-31")).toBe("2027-01-31");
  });

  it("calcule les jalons de conservation", () => {
    expect(licenceMilestones("2026-12-31")).toEqual({
      trialEndsAt: "2026-12-31",
      day30: "2027-01-30",
      day46: "2027-02-15",
      day53: "2027-02-22",
      day60: "2027-03-01",
    });
  });

  it("positionne l'école dans l'essai", () => {
    expect(trialStage({ trialEndsAt: null, today: "2026-12-01" })).toBe("not_started");
    expect(trialStage({ trialEndsAt: "2026-12-31", today: "2026-12-01" })).toBe("in_trial");
    expect(trialStage({ trialEndsAt: "2026-12-31", today: "2026-12-31" })).toBe("read_only");
    expect(trialStage({ trialEndsAt: "2026-12-31", today: "2027-02-15" })).toBe("deletion_marked");
    expect(trialStage({ trialEndsAt: "2026-12-31", today: "2027-03-01" })).toBe("purge_due");
    expect(
      trialStage({ trialEndsAt: "2026-12-31", today: "2027-03-01", licencePaidAt: "2027-01-05" }),
    ).toBe("paid");
  });
});
