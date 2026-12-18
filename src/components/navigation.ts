import type { NavIconName } from "@/components/nav-icons";

export interface NavLink {
  href: string;
  label: string;
  /** Libellé court pour la barre du bas, quand le libellé complet ne tient pas. */
  shortLabel?: string;
  icon: NavIconName;
}

/**
 * Menu latéral de bureau : toutes les entrées, regroupées par usage.
 * Sur mobile, seules `mainLinks` occupent la barre du bas et `moreLinks`
 * remplit la feuille « Plus ».
 */
export const navGroups: ReadonlyArray<{ label: string; links: readonly NavLink[] }> = [
  {
    label: "Pilotage",
    links: [
      { href: "/", label: "Accueil", icon: "home" },
      { href: "/eleves", label: "Élèves", icon: "students" },
      { href: "/paiements/nouveau", label: "Enregistrer un paiement", shortLabel: "Paiement", icon: "payment" },
      { href: "/retards", label: "Retards", icon: "overdue" },
      { href: "/rappels", label: "Rappels", icon: "reminders" },
    ],
  },
  {
    label: "Communication",
    links: [
      { href: "/envois/apercu", label: "Aperçu des envois", icon: "outbox" },
      { href: "/messages", label: "Messages", icon: "messages" },
      { href: "/consentements", label: "Désinscriptions", icon: "consents" },
    ],
  },
  {
    label: "Structure",
    links: [
      { href: "/annees-classes", label: "Années et classes", icon: "calendar" },
      { href: "/import", label: "Importer un CSV", icon: "import" },
    ],
  },
  {
    label: "Compte",
    links: [
      { href: "/abonnement", label: "Abonnement", icon: "subscription" },
      { href: "/reglages", label: "Réglages", icon: "settings" },
    ],
  },
];

/** Barre du bas sur mobile : les cinq écrans du quotidien. */
export const mainLinks: readonly NavLink[] = navGroups[0].links;

/** Feuille « Plus » sur mobile : tout le reste, sauf l'accueil déjà présent. */
export const moreLinks: readonly NavLink[] = navGroups
  .slice(1)
  .flatMap((group) => group.links);

export function isActiveLink(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
