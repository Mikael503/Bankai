import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("rapport de migration V2.1", () => {
  it("indique explicitement qu'aucune migration n'a été appliquée en dry-run", () => {
    const report = readFileSync("docs/migration-v2-1.md", "utf8");
    expect(report).toContain("migration appliquée : non");
    expect(report).toContain("Aucun paiement ni envoi réel");
  });

  it("ne contient aucun appel de backfill dans le rapport", () => {
    const report = readFileSync("docs/migration-v2-1.md", "utf8");
    expect(report).not.toContain("Backfill terminé");
  });
});
