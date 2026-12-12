import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { legalLinks, prices, retention } from "@/lib/legal";
import { ANNUAL_DEFAULTS } from "@/lib/v2/annual-config";
import { LICENCE_DEFAULTS } from "@/lib/v2/licence";

/**
 * Les textes légaux ne doivent jamais annoncer un prix ou un délai différent
 * de celui réellement appliqué par le code.
 */
describe("documents légaux", () => {
  it("reprend les montants et les délais appliqués par la licence", () => {
    expect(prices.licenceXof).toBe(LICENCE_DEFAULTS.licenceXof);
    expect(prices.maintenanceXof).toBe(LICENCE_DEFAULTS.maintenanceXof);
    expect(prices.trialDays).toBe(LICENCE_DEFAULTS.trialDays);
    expect(prices.dataRetentionDays).toBe(LICENCE_DEFAULTS.dataRetentionDays);
    expect(prices.refundDays).toBe(ANNUAL_DEFAULTS.refundDays);
  });

  it("annonce des durées de conservation non vides", () => {
    for (const [key, value] of Object.entries(retention)) {
      expect(value.length, key).toBeGreaterThan(20);
    }
  });

  it("chaque lien du pied de page mène à une page réelle", () => {
    for (const link of legalLinks) {
      const page = path.join(process.cwd(), "src", "app", link.href, "page.tsx");
      expect(fs.existsSync(page), `${link.href} → ${page}`).toBe(true);
    }
  });

  it("les documents légaux sont reliés depuis le pied de page de l'application", () => {
    const layout = fs.readFileSync(path.join(process.cwd(), "src", "app", "layout.tsx"), "utf8");
    expect(layout).toContain("LegalFooter");
    for (const link of legalLinks) {
      expect(layout).not.toContain(link.href);
    }
    const footer = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "legal", "LegalFooter.tsx"),
      "utf8",
    );
    expect(footer).toContain("legalLinks");
  });
});
