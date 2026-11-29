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

  it("signale les doublons de factures et la colonne is_annual", () => {
    const report = readFileSync("docs/migration-v2-1.md", "utf8");
    expect(report).toContain("| Écoles avec plusieurs factures actives |");
    expect(report).toContain("| Colonne is_annual |");
  });

  it("limite l'unicité aux factures annuelles et rend le backfill appelable par service_role", () => {
    const sql = readFileSync("supabase/migrations/0007_v2_1.sql", "utf8");
    expect(sql).toContain("is_annual boolean not null default false");
    expect(sql).toContain("where is_annual and status <> 'cancelled'");
    const start = sql.indexOf("function public.apply_v2_1_backfill");
    const end = sql.indexOf("revoke all on function public.apply_v2_1_backfill", start);
    const backfill = sql.slice(start, end);
    expect(backfill).not.toContain("is_platform_admin()");
  });
});
