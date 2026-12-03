import { describe, expect, it } from "vitest";
import { dueTrialEmails } from "@/lib/v2/trial-emails";

describe("e-mails d'essai", () => {
  it("envoie le rappel à 7 jours", () => {
    expect(
      dueTrialEmails({ today: "2026-12-24", trialEndsAt: "2026-12-31", sent: [] }),
    ).toContain("trial_reminder_7");
  });

  it("envoie le rappel à 1 jour", () => {
    expect(
      dueTrialEmails({ today: "2026-12-30", trialEndsAt: "2026-12-31", sent: [] }),
    ).toContain("trial_reminder_1");
  });

  it("est idempotent : un e-mail déjà journalisé n'est plus dû", () => {
    const due = dueTrialEmails({
      today: "2026-12-24",
      trialEndsAt: "2026-12-31",
      sent: ["welcome", "trial_reminder_7"],
    });
    expect(due).not.toContain("welcome");
    expect(due).not.toContain("trial_reminder_7");
  });

  it("envoie la fin d'essai puis les avertissements de suppression", () => {
    expect(
      dueTrialEmails({ today: "2026-12-31", trialEndsAt: "2026-12-31", sent: [] }),
    ).toContain("trial_ended");
    expect(
      dueTrialEmails({ today: "2027-01-30", trialEndsAt: "2026-12-31", sent: [] }),
    ).toContain("deletion_warning_30");
    expect(
      dueTrialEmails({ today: "2027-02-22", trialEndsAt: "2026-12-31", sent: [] }),
    ).toContain("deletion_warning_7");
  });

  it("n'envoie plus rien à une école qui a payé", () => {
    expect(
      dueTrialEmails({
        today: "2027-02-22",
        trialEndsAt: "2026-12-31",
        licencePaidAt: "2027-01-05",
        sent: [],
      }),
    ).toEqual([]);
  });

  it("n'envoie rien avant la confirmation", () => {
    expect(dueTrialEmails({ today: "2026-12-24", trialEndsAt: null, sent: [] })).toEqual([]);
  });
});
