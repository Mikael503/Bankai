import Link from "next/link";
import { legalLinks, productName, publisher } from "@/lib/legal";

/**
 * Pied de page commun : seul point d'accès permanent aux documents légaux,
 * y compris pour un utilisateur connecté.
 */
export function LegalFooter() {
  return (
    <footer
      data-legal-footer="true"
      className="mx-auto mt-10 max-w-2xl border-t border-line px-3 pb-24 pt-5 text-xs text-ink-muted md:max-w-3xl md:px-8 md:pb-10"
    >
      <nav aria-label="Informations légales">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {legalLinks.map((link) => (
            <li key={link.href}>
              <Link className="inline-flex min-h-9 items-center hover:text-brand-700" href={link.href}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="mt-3 leading-relaxed">
        {productName} est un service édité par {publisher.legalName}, {publisher.legalForm.toLowerCase()}{" "}
        établi au {publisher.country}. Les montants sont exprimés en francs CFA (FCFA).
      </p>
      <p className="mt-2">
        Courriel :{" "}
        <a className="underline hover:text-brand-700" href={`mailto:${publisher.email}`}>
          {publisher.email}
        </a>{" "}
        — Téléphone :{" "}
        <a className="underline hover:text-brand-700" href={`tel:${publisher.phone.replace(/\s+/g, "")}`}>
          {publisher.phone}
        </a>
      </p>
      <p className="mt-2">
        Application hébergée par Vercel Inc. et base de données par Supabase Inc. Service destiné aux
        professionnels de l&apos;éducation.
      </p>
    </footer>
  );
}
