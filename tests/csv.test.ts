import { describe, expect, it } from "vitest";
import { CSV_TEMPLATE, parseCsv, parseImportRows, toCsv } from "@/lib/domain/csv";
import { DEFAULT_PHONE_CONFIG } from "@/lib/domain/phone";

describe("lecture CSV", () => {
  it("gère les points-virgules, les guillemets et les retours à la ligne Windows", () => {
    const rows = parseCsv('nom;prenom\r\n"Doe; John";Jean\r\n');
    expect(rows[0]).toEqual(["nom", "prenom"]);
    expect(rows[1]).toEqual(["Doe; John", "Jean"]);
  });

  it("importe le modèle fourni", () => {
    const rows = parseImportRows(CSV_TEMPLATE, DEFAULT_PHONE_CONFIG);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ lastName: "Doe", firstName: "Jean", className: "6e", guardianName: "Mme Doe" });
    expect(rows[0].error).toBeUndefined();
  });

  it("signale les erreurs ligne par ligne", () => {
    const csv = [
      "nom;prenom;classe;nom_parent;telephone_parent",
      "Doe;Jean;6e;Mme Doe;01 96 12 34 56",
      "Doe;Marie;6e;Mme Doe;invalid",
      "Zossou;Awa;5e;M. Zossou;",
    ].join("\r\n");
    const rows = parseImportRows(csv, DEFAULT_PHONE_CONFIG);
    expect(rows[0].error).toBeUndefined();
    expect(rows[1].error).toContain("Numéro invalide");
    expect(rows[2].error).toContain("obligatoires");
  });

  it("détecte les doublons même nom et même classe", () => {
    const csv = [
      "nom;prenom;classe;nom_parent;telephone_parent",
      "Doe;Jean;6e;Mme Doe;01 96 12 34 56",
      "Doe;Jean;6e;Mme Doe;01 96 12 34 57",
      "Doe;Jean;5e;Mme Doe;01 96 12 34 58",
    ].join("\n");
    const rows = parseImportRows(csv, DEFAULT_PHONE_CONFIG);
    expect(rows[1].duplicateOf).toBe(2);
    expect(rows[2].duplicateOf).toBeUndefined();
  });

  it("rejette un fichier sans en-tête conforme", () => {
    expect(() => parseImportRows("a;b;c\n1;2;3", DEFAULT_PHONE_CONFIG)).toThrow(/En-tête/);
  });

  it("échappe les cellules à l'export", () => {
    const csv = toCsv(["élève", "montant"], [["Doe; Jean", 10000]]);
    expect(csv).toContain('"Doe; Jean";10000');
  });
});
