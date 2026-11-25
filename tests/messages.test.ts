import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES, renderMessage, validateTemplate } from "@/lib/domain/messages";

const variables = {
  parent: "Mme Dossou",
  eleve: "Awa Dossou",
  classe: "6e",
  montant: 25000,
  echeance: "2026-10-01",
  ecole: "École Espoir",
  date: "2026-11-25",
  solde: 10000,
};

describe("modèles de messages", () => {
  it("remplace toutes les variables définies", () => {
    const rendered = renderMessage(DEFAULT_TEMPLATES.before_due, variables);
    expect(rendered).toContain("Bonjour Mme Dossou");
    expect(rendered).toContain("25 000 FCFA pour Awa Dossou (6e)");
    expect(rendered).toContain("due le 01/10/2026");
    expect(rendered).not.toContain("{");
  });

  it("formate le reçu avec le solde restant", () => {
    const rendered = renderMessage(DEFAULT_TEMPLATES.receipt, variables);
    expect(rendered).toContain("Solde restant : 10 000 FCFA");
    expect(rendered).toContain("reçu le 25/11/2026");
  });

  it("refuse un modèle vide, inconnu ou non transactionnel", () => {
    expect(validateTemplate("")).not.toBeNull();
    expect(validateTemplate("Bonjour {inconnu}")).not.toBeNull();
    expect(validateTemplate("Bonjour {parent}, nous saisirons le tribunal.")).not.toBeNull();
    expect(validateTemplate(DEFAULT_TEMPLATES.late)).toBeNull();
  });
});
