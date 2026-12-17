import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function expectNoAccessibilityViolations(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    })),
  ).toEqual([]);
}

test.describe("pages publiques", () => {
  test("accueil : vitrine et JSON-LD", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/SchoolHub/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Mentions légales" }).first()).toBeVisible();
  });

  test("mentions légales : adresse de l'éditeur", async ({ page }) => {
    const response = await page.goto("/mentions-legales");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Mentions légales" })).toBeVisible();
    await expect(page.getByText(/Agla, rue de la Pharmacie Archange/)).toBeVisible();
  });

  test("politique de confidentialité : région Supabase", async ({ page }) => {
    const response = await page.goto("/politique-confidentialite");
    expect(response?.status()).toBe(200);
    await expect(page.getByText(/Central EU \/ Francfort, eu-central-1/)).toBeVisible();
  });

  test("connexion : formulaire accessible", async ({ page }) => {
    const response = await page.goto("/connexion");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Connexion" })).toBeVisible();
    await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
    await expect(page.getByLabel("Mot de passe", { exact: true })).toBeVisible();
  });

  test("espace parent : page noindex et formulaire", async ({ page }) => {
    const response = await page.goto("/parent");
    expect(response?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByLabel("Numéro de téléphone")).toBeVisible();
    await expect(page.getByLabel(/Code d/)).toBeVisible();
  });

  test("robots, sitemap et cron protégé", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain("Disallow: /parent");
    expect(robotsText).toContain("Sitemap:");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain("<urlset");

    const cron = await request.get("/api/cron/daily");
    expect(cron.status()).toBe(401);
  });
});

test.describe("accessibilité automatisée (axe)", () => {
  for (const path of ["/", "/connexion", "/mentions-legales", "/parent"]) {
    test(`aucune violation WCAG A/AA sur ${path}`, async ({ page }) => {
      await page.goto(path);
      await expectNoAccessibilityViolations(page);
    });
  }
});
