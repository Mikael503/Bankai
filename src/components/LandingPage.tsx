import Link from "next/link";
import { DashboardPreview } from "@/components/landing/DashboardPreview";
import { LandingPhoto } from "@/components/landing/LandingPhoto";
import { legalLinks } from "@/lib/legal";

function LogoMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-brand-600" />
      <path d="M9 17l5 5 9-11" fill="none" className="stroke-on-brand" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="text-brand-700" aria-hidden="true">
      <path d="M5 12l4 4 10-10" />
    </svg>
  );
}

const features = [
  {
    title: "Suivi des paiements",
    description:
      "Échéances, soldes et encaissements en FCFA entiers, par classe et par élève. Chaque paiement garde une trace : une erreur s'annule avec un motif, rien ne disparaît en silence.",
    wide: true,
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2z" />
        <path d="M9 9h6M9 13h4" />
      </svg>
    ),
    tags: [
      { label: "Tranche 1 · payée", tone: "bg-paid-bg text-paid-fg" },
      { label: "Tranche 2 · payée", tone: "bg-paid-bg text-paid-fg" },
      { label: "Tranche 3 · à payer", tone: "bg-partial-bg text-partial-fg" },
    ],
  },
  {
    title: "Les retards, tout de suite",
    description:
      "Quatre statuts lisibles, écrits en toutes lettres. Triez par montant en retard et exportez la liste en un clic.",
    wide: false,
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    ),
    tags: [
      { label: "Soldé", tone: "bg-paid-bg text-paid-fg" },
      { label: "À jour", tone: "bg-current-bg text-current-fg" },
      { label: "Partiel", tone: "bg-partial-bg text-partial-fg" },
      { label: "En retard", tone: "bg-late-bg text-late-fg" },
    ],
  },
  {
    title: "Relances WhatsApp",
    description:
      "Un message poli et prêt pour chaque parent en retard, envoyé automatiquement sur son numéro WhatsApp. Vous gardez la main : aperçu, annulation, désinscription et plafonds.",
    wide: false,
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 5h16v11H9l-5 4z" />
        <path d="M8 9h8M8 12h5" />
      </svg>
    ),
    tags: [
      { label: "Heures calmes", tone: "bg-brand-50 text-ink" },
      { label: "Plafond de messages", tone: "bg-brand-50 text-ink" },
      { label: "Suivi des livraisons", tone: "bg-brand-50 text-ink" },
    ],
  },
  {
    title: "Import depuis Excel",
    description:
      "Importez vos élèves et leurs parents depuis un fichier CSV. Les erreurs s'affichent ligne par ligne avant validation et les doublons sont repérés.",
    wide: true,
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="5" width="16" height="14" rx="2" />
        <path d="M4 10h16M10 10v9" />
      </svg>
    ),
    tags: [
      { label: "Excel et CSV", tone: "bg-brand-50 text-ink" },
      { label: "Aperçu des erreurs", tone: "bg-brand-50 text-ink" },
      { label: "Doublons détectés", tone: "bg-brand-50 text-ink" },
    ],
  },
];

const steps = [
  {
    number: "01",
    title: "Importez vos élèves",
    description:
      "Un fichier Excel ou CSV suffit. Définissez vos classes, vos frais et le nombre de tranches de paiement.",
  },
  {
    number: "02",
    title: "Enregistrez les paiements",
    description:
      "Espèces ou mobile money, en quelques gestes. Un reçu est prêt à être envoyé au parent.",
  },
  {
    number: "03",
    title: "Relancez sans effort",
    description:
      "La liste des retards et les messages sont prêts chaque jour. Vous vérifiez, puis les rappels partent aux parents qui ont donné leur accord.",
  },
];

const pricingPoints = [
  "Licence unique de 100 000 FCFA",
  "Maintenance de 30 000 FCFA par an dès la 2e année",
  "Relances WhatsApp incluses après la souscription",
];

export function LandingPage() {
  return (
    <div data-landing="true" className="min-h-screen bg-surface text-ink">
      <header className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-4 px-6 py-5">
        <Link href="/" className="flex items-center gap-2.5 text-ink">
          <LogoMark />
          <span className="font-display text-xl font-semibold tracking-[-0.01em]">SchoolHub</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-1.5">
          <a href="#fonctions" className="min-h-11 px-3.5 py-3 text-[15px] font-medium text-ink hover:text-brand-700">Fonctionnalités</a>
          <a href="#tarifs" className="min-h-11 px-3.5 py-3 text-[15px] font-medium text-ink hover:text-brand-700">Tarifs</a>
          <Link href="/connexion" className="btn min-h-11 rounded-xl bg-brand-600 px-[22px] py-3 text-[15px] font-semibold text-on-brand hover:bg-brand-700">Se connecter</Link>
        </nav>
      </header>

      <section id="accueil" className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-14 px-6 pb-[88px] pt-12">
        <div className="flex min-w-0 flex-1 basis-[460px] flex-col gap-6">
          <span className="text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-700">Écoles privées du Bénin</span>
          <h1 className="m-0 font-display text-[clamp(2.5rem,5.4vw,4.25rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-ink">
            Sachez qui a payé. Relancez les autres, sans y penser.
          </h1>
          <p className="m-0 max-w-[540px] text-[19px] leading-[1.6] text-ink-muted">
            Élèves, paiements, retards et rappels WhatsApp au même endroit. Simple à prendre en main, en FCFA, et fait pour fonctionner sur un téléphone.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/inscription" className="btn min-h-[52px] rounded-[14px] bg-brand-600 px-7 py-[15px] text-base font-semibold text-on-brand hover:bg-brand-700">Essai gratuit de 30 jours</Link>
            <Link href="/connexion" className="btn min-h-[52px] rounded-[14px] border border-line bg-card px-7 py-3.5 text-base font-semibold text-ink hover:bg-brand-50">Se connecter</Link>
          </div>
          <p className="m-0 text-sm leading-[1.6] text-ink-muted">
            Pas encore de compte ? Créez celui de votre école en quelques minutes.
          </p>
          <ul className="mt-2 flex list-none flex-wrap gap-x-7 gap-y-2.5 p-0 text-sm font-medium text-ink-muted">
            {["30 jours d'essai", "Une licence unique, sans forfait par élève", "Rien à installer"].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckIcon />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 flex-1 basis-[440px]">
          <DashboardPreview />
        </div>
      </section>

      <section id="fonctions" className="bg-brand-50">
        <div className="mx-auto max-w-[1180px] px-6 py-[88px]">
          <div className="mb-11 flex max-w-[700px] flex-col gap-3.5">
            <span className="text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-700">Fonctionnalités</span>
            <h2 className="m-0 font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.1] tracking-[-0.015em]">
              Ce dont le secrétariat a besoin. Rien de plus.
            </h2>
            <p className="m-0 text-lg leading-[1.6] text-ink-muted">
              Quelques écrans clairs pour suivre l&apos;argent de l&apos;école, sans formation longue.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {features.map((feature) => (
              <article
                key={feature.title}
                className={`flex min-w-0 flex-col gap-4 rounded-3xl border border-line bg-card p-8 ${feature.wide ? "md:col-span-2" : ""}`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-brand-100 text-brand-700">
                  {feature.icon}
                </div>
                <h3 className="m-0 font-display text-[26px] font-semibold leading-[1.2]">{feature.title}</h3>
                <p className="m-0 max-w-[540px] text-base leading-[1.6] text-ink-muted">{feature.description}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {feature.tags.map((tag) => (
                    <span key={tag.label} className={`rounded-full px-3.5 py-2 text-[13px] font-semibold ${tag.tone}`}>
                      {tag.label}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>

          <ul className="mt-8 flex list-none flex-wrap gap-x-9 gap-y-3 p-0 text-[15px] font-medium text-ink">
            {[
              "Chaque école ne voit que ses propres données",
              "Interface entièrement en français",
              "Pensé d'abord pour le téléphone",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckIcon />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="etapes">
        <div className="mx-auto max-w-[1180px] px-6 py-[88px]">
          <div className="mb-12 flex max-w-[700px] flex-col gap-3.5">
            <span className="text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-700">Mise en route</span>
            <h2 className="m-0 font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.1] tracking-[-0.015em]">
              Prêt en trois étapes.
            </h2>
          </div>
          <div className="flex flex-wrap gap-10">
            {steps.map((step) => (
              <div key={step.number} className="flex min-w-0 flex-1 basis-[280px] flex-col gap-3 border-t-2 border-ink pt-6">
                <span className="font-display text-5xl font-medium leading-none text-brand-700">{step.number}</span>
                <h3 className="m-0 text-[21px] font-semibold">{step.title}</h3>
                <p className="m-0 text-base leading-[1.6] text-ink-muted">{step.description}</p>
              </div>
            ))}
          </div>

          <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3">
            <LandingPhoto
              className="md:col-span-2"
              src="/landing/secretariat.svg"
              alt="Illustration du secrétariat d'une école privée : une secrétaire derrière son bureau, deux élèves devant l'ordinateur."
              caption="Le secrétariat garde la vue sur les paiements, les retards et les messages."
              sizes="(max-width: 768px) 100vw, 760px"
            />
            <LandingPhoto
              src="/landing/parent-phone.svg"
              alt="Illustration d'un parent qui reçoit un rappel de paiement sur son téléphone."
              caption="Chaque rappel arrive sur le téléphone du parent, avec son accord."
              ratio="portrait"
              sizes="(max-width: 768px) 100vw, 360px"
            />
          </div>
        </div>
      </section>

      <section id="tarifs" className="bg-brand-50">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-14 px-6 py-[88px]">
          <div className="flex min-w-0 flex-1 basis-[400px] flex-col gap-5">
            <span className="text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-700">Tarifs</span>
            <h2 className="m-0 font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.1] tracking-[-0.015em]">
              Une licence unique. Une maintenance annuelle simple.
            </h2>
            <p className="m-0 max-w-[480px] text-lg leading-[1.6] text-ink-muted">
              Pas de forfait par élève, pas de calcul à refaire chaque année. Vous réglez la licence une seule fois, puis la maintenance à partir de la deuxième année.
            </p>
            <ul className="m-0 mt-2 flex list-none flex-col gap-3 p-0 text-base font-medium text-ink">
              {pricingPoints.map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <CheckIcon size={20} />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex min-w-0 flex-1 basis-[420px] flex-col gap-4">
            <article className="rounded-3xl border border-line bg-card p-7">
              <p className="m-0 text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-700">Licence</p>
              <p className="m-0 mt-2 font-display text-4xl font-semibold">100 000 FCFA</p>
              <p className="m-0 mt-2 text-sm leading-[1.6] text-ink-muted">
                Paiement unique. Active le compte immédiatement et ouvre les relances WhatsApp.
              </p>
            </article>
            <article className="rounded-3xl border border-line bg-card p-7">
              <p className="m-0 text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-700">Maintenance</p>
              <p className="m-0 mt-2 font-display text-4xl font-semibold">30 000 FCFA / an</p>
              <p className="m-0 mt-2 text-sm leading-[1.6] text-ink-muted">
                À partir de la 2e année, pour continuer à recevoir les mises à jour et conserver l&apos;accès complet.
              </p>
            </article>
            <p className="m-0 text-sm leading-[1.6] text-ink-muted">
              Essai gratuit de 30 jours. Pendant l&apos;essai, tout est accessible sauf les relances WhatsApp, disponibles après la souscription.
            </p>
          </div>
        </div>
      </section>

      <section id="connexion" className="bg-brand-600 text-on-brand">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-9 px-6 py-[88px]">
          <div className="flex min-w-0 flex-1 basis-[480px] flex-col gap-4">
            <h2 className="m-0 max-w-[640px] font-display text-[clamp(2rem,4.4vw,3.25rem)] font-semibold leading-[1.08] tracking-[-0.015em]">
              Prêt à voir clair dans vos frais de scolarité ?
            </h2>
            <p className="m-0 max-w-[520px] text-lg leading-[1.6] text-on-brand">
              Connectez-vous pour suivre vos élèves, vos paiements et vos retards.
            </p>
            <p className="m-0 max-w-[520px] text-sm leading-[1.6] text-on-brand">
              Pas encore de compte ? Créez celui de votre école en quelques minutes.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/inscription" className="btn min-h-[52px] rounded-[14px] bg-surface px-7 py-[15px] text-base font-semibold text-ink hover:bg-card">Essai gratuit de 30 jours</Link>
            <Link href="/connexion" className="btn min-h-[52px] rounded-[14px] border border-on-brand/50 px-7 py-3.5 text-base font-semibold text-on-brand hover:bg-card/10">Se connecter</Link>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-[1180px] flex-wrap items-start justify-between gap-6 px-6 pb-12 pt-10">
        <div className="flex max-w-[420px] flex-col gap-2">
          <span className="font-display text-lg font-semibold">SchoolHub</span>
          <p className="m-0 text-sm leading-[1.6] text-ink-muted">
            Pour les écoles privées du Bénin. Les écrans présentés sur cette page utilisent des données fictives.
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-2 gap-y-1" aria-label="Liens de pied de page">
          <a href="#fonctions" className="px-3 py-2.5 text-sm font-medium text-ink hover:text-brand-700">Fonctionnalités</a>
          <a href="#tarifs" className="px-3 py-2.5 text-sm font-medium text-ink hover:text-brand-700">Tarifs</a>
          <Link href="/connexion" className="px-3 py-2.5 text-sm font-medium text-ink hover:text-brand-700">Se connecter</Link>
          {legalLinks.map((link) => (
            <Link key={link.href} href={link.href} className="px-3 py-2.5 text-sm font-medium text-ink hover:text-brand-700">
              {link.label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}
