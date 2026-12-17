import { LEGAL_UPDATED_AT } from "@/lib/legal";

export interface LegalSection {
  heading: string;
  paragraphs?: readonly string[];
  items?: readonly string[];
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Mise en page commune aux documents légaux : titre, date de mise à jour,
 * sommaire cliquable et sections numérotées.
 */
export function LegalDocument({
  title,
  intro,
  sections,
}: {
  title: string;
  intro?: string;
  sections: readonly LegalSection[];
}) {
  const entries = sections.map((section) => ({
    ...section,
    id: slugify(section.heading),
  }));

  return (
    <article className="mx-auto mt-6 max-w-2xl">
      <h1 className="font-display text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-ink-muted">
        Dernière mise à jour : {LEGAL_UPDATED_AT}
      </p>

      {intro ? (
        <p className="mt-4 rounded-2xl border border-line bg-brand-50 p-4 text-sm leading-relaxed text-ink">
          {intro}
        </p>
      ) : null}

      <nav aria-label="Sommaire" className="mt-5 text-sm">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Sommaire
        </h2>
        <ol className="mt-2 space-y-1">
          {entries.map((entry, index) => (
            <li key={entry.id}>
              <a
                className="inline-flex min-h-9 items-center text-brand-700 underline decoration-brand-100 underline-offset-4 hover:decoration-brand-600"
                href={`#${entry.id}`}
              >
                {index + 1}. {entry.heading}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mt-5 space-y-6 rounded-3xl border border-line bg-card p-5 text-sm leading-relaxed text-ink sm:p-6">
        {entries.map((entry, index) => (
          <section key={entry.id} id={entry.id} className="scroll-mt-6">
            <h2 className="font-display text-lg font-semibold">
              {index + 1}. {entry.heading}
            </h2>
            {entry.items ? (
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                {entry.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
            {entry.paragraphs?.map((paragraph) => (
              <p key={paragraph} className="mt-2">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
