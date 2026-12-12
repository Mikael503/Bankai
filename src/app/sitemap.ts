import type { MetadataRoute } from "next";

const baseUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");

const lastModified = new Date("2026-12-12T00:00:00.000Z");

/**
 * Seules les pages publiques figurent au plan du site. Les écrans de gestion
 * dépendent d'une session et n'ont aucune valeur pour un moteur de recherche.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${baseUrl}/`, lastModified, changeFrequency: "monthly", priority: 1 },
    { url: `${baseUrl}/inscription`, lastModified, changeFrequency: "yearly", priority: 0.8 },
    { url: `${baseUrl}/connexion`, lastModified, changeFrequency: "yearly", priority: 0.3 },
    {
      url: `${baseUrl}/conditions-generales-de-vente`,
      lastModified,
      changeFrequency: "yearly",
      priority: 0.5,
    },
    { url: `${baseUrl}/mentions-legales`, lastModified, changeFrequency: "yearly", priority: 0.4 },
    {
      url: `${baseUrl}/conditions-utilisation`,
      lastModified,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/politique-confidentialite`,
      lastModified,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    { url: `${baseUrl}/contact`, lastModified, changeFrequency: "yearly", priority: 0.4 },
  ];
}
