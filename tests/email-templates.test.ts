import { describe, expect, it } from "vitest";
import { buildEmailTemplate } from "@/lib/v2/email-templates";
import type { TrialEmailType } from "@/lib/v2/types";

const types: TrialEmailType[] = [
  "welcome",
  "trial_reminder_7",
  "trial_reminder_1",
  "trial_ended",
  "deletion_warning_30",
  "deletion_warning_7",
];

describe("modèles d'e-mails", () => {
  it("produit un HTML et un texte pour chaque type", () => {
    for (const type of types) {
      const email = buildEmailTemplate(type, {
        schoolName: "École Test",
        directorName: "Awa",
        trialEndsAt: "2026-12-31",
        appUrl: "https://exemple.bj",
      });
      expect(email.subject.length).toBeGreaterThan(0);
      expect(email.html).toContain("#087AB7");
      expect(email.text.length).toBeGreaterThan(0);
    }
  });

  it("échappe le nom de l'école dans le HTML", () => {
    const email = buildEmailTemplate("welcome", {
      schoolName: "<script>alert(1)</script>",
      trialEndsAt: "2026-12-31",
      appUrl: "https://exemple.bj",
    });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
  });

  it("ne contient aucune donnée personnelle d'élève", () => {
    for (const type of types) {
      const email = buildEmailTemplate(type, {
        schoolName: "École Test",
        trialEndsAt: "2026-12-31",
        appUrl: "https://exemple.bj",
      });
      const content = `${email.html} ${email.text}`;
      expect(content).not.toMatch(/\+\d{8,}/);
      expect(content.toLowerCase()).not.toContain("solde");
      expect(content.toLowerCase()).not.toContain("montant dû");
      expect(content.toLowerCase()).not.toContain("numéro de téléphone");
    }
  });
});
