import type { MetadataRoute } from "next";

const baseUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");

/** Pages publiques indexables : vitrine, inscription, connexion et documents légaux. */
const publicPaths = [
  "/",
  "/inscription",
  "/connexion",
  "/mentions-legales",
  "/conditions-generales-de-vente",
  "/conditions-utilisation",
  "/politique-confidentialite",
  "/contact",
];

/** Espaces privés : jamais indexés, même anonymes (ils redirigent vers la connexion). */
const privatePaths = [
  "/eleves",
  "/paiements",
  "/retards",
  "/rappels",
  "/messages",
  "/consentements",
  "/annees-classes",
  "/envois",
  "/import",
  "/abonnement",
  "/reglages",
  "/admin",
  "/recu/",
  "/parent",
  "/simulateur",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: publicPaths,
        disallow: privatePaths,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
