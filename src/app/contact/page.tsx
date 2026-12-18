import type { Metadata } from "next";
import Link from "next/link";
import { legalLinks, productName, publisher } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Contacter l'équipe de SchoolHub : assistance, facturation, données personnelles et signalements.",
  alternates: { canonical: "/contact" },
};

const topics = [
  {
    title: "Assistance et utilisation",
    description:
      "Connexion, saisie des élèves, import CSV, reçus, relances WhatsApp, export des données.",
  },
  {
    title: "Facturation et abonnement",
    description:
      "Licence, maintenance annuelle, facture, remboursement dans les 30 jours, changement d'école référente.",
  },
  {
    title: "Données personnelles",
    description:
      "Accès, rectification, effacement, désinscription des relances WhatsApp, incident de sécurité.",
  },
  {
    title: "Signalement",
    description:
      "Contenu illicite, atteinte à un droit, dysfonctionnement bloquant ou usage abusif d'un compte.",
  },
];

export default function ContactPage() {
  return (
    <article className="mx-auto mt-6 max-w-2xl">
      <h1 className="font-display text-3xl font-semibold">Contact</h1>
      <p className="mt-2 text-sm text-ink-muted">
        Une seule personne répond aux demandes : comptez un délai de réponse de deux jours ouvrés,
        et de 30 jours au plus pour les demandes relatives aux données personnelles.
      </p>

      <section className="mt-5 rounded-3xl border border-line bg-card p-5 text-sm leading-relaxed text-ink sm:p-6">
        <h2 className="font-display text-lg font-semibold">Coordonnées</h2>
        <dl className="mt-3 grid gap-3">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Courriel
            </dt>
            <dd className="mt-0.5">
              <a
                className="font-semibold text-brand-700 underline decoration-brand-100 underline-offset-4 hover:decoration-brand-600"
                href={`mailto:${publisher.email}`}
              >
                {publisher.email}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Téléphone
            </dt>
            <dd className="mt-0.5">{publisher.phone}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Domicile professionnel
            </dt>
            <dd className="mt-0.5">
              {publisher.address}, {publisher.city}, {publisher.country}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Exploitant
            </dt>
            <dd className="mt-0.5">
              {publisher.legalName} — {productName}, {publisher.legalForm.toLowerCase()}
            </dd>
          </div>
        </dl>
      </section>

      <section className="mt-5 rounded-3xl border border-line bg-card p-5 text-sm leading-relaxed text-ink sm:p-6">
        <h2 className="font-display text-lg font-semibold">Quel sujet vous concerne ?</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {topics.map((topic) => (
            <li key={topic.title} className="rounded-2xl border border-line bg-surface p-4">
              <p className="font-semibold">{topic.title}</p>
              <p className="mt-1 text-ink-muted">{topic.description}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-ink-muted">
          Pour accélérer le traitement, indiquez le nom de votre école et, si possible, l&apos;adresse
          e-mail du compte concerné. N&apos;envoyez jamais de mot de passe par e-mail.
        </p>
      </section>

      <section className="mt-5 rounded-3xl border border-line bg-card p-5 text-sm leading-relaxed text-ink sm:p-6">
        <h2 className="font-display text-lg font-semibold">Avant d&apos;écrire</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            Un parent qui veut consulter ou corriger les données de son enfant doit s&apos;adresser
            d&apos;abord à l&apos;école : c&apos;est elle qui tient le dossier.
          </li>
          <li>
            La suppression d&apos;une école est définitive. Exportez vos données avant d&apos;en faire
            la demande.
          </li>
          <li>
            Le compte passe en lecture seule à la fin de l&apos;essai : la licence et la maintenance
            sont détaillées dans les{" "}
            <Link
              className="font-semibold text-brand-700 underline"
              href="/conditions-generales-de-vente"
            >
              conditions de vente
            </Link>
            .
          </li>
        </ul>
      </section>

      <nav aria-label="Documents légaux" className="mt-6 text-sm">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {legalLinks
            .filter((link) => link.href !== "/contact")
            .map((link) => (
              <li key={link.href}>
                <Link
                  className="inline-flex min-h-9 items-center text-brand-700 underline decoration-brand-100 underline-offset-4 hover:decoration-brand-600"
                  href={link.href}
                >
                  {link.label}
                </Link>
              </li>
            ))}
        </ul>
      </nav>
    </article>
  );
}
