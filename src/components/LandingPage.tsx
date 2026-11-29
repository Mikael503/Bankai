import Link from "next/link";
import { Bricolage_Grotesque, Figtree } from "next/font/google";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-bricolage",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-figtree",
  display: "swap",
});

const headingFont = { fontFamily: "var(--font-bricolage), var(--font-figtree), sans-serif" };

const features = [
  {
    title: "Suivi des paiements",
    description: "Échéances, soldes et encaissements en FCFA entiers, par classe et par élève.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />
      </svg>
    ),
  },
  {
    title: "Relances WhatsApp",
    description: "Rappels automatiques aux parents, avec consentement, plafonds et suivi des livraisons.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.6-5.3A8.5 8.5 0 1 1 21 12Z" />
      </svg>
    ),
  },
  {
    title: "Abonnement annuel",
    description: "Un forfait par année scolaire, calculé selon l'effectif. 30 jours d'essai pour démarrer.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
    ),
  },
];

export function LandingPage() {
  return (
    <div
      data-landing="true"
      className={`${bricolage.variable} ${figtree.variable} bg-[#f4f7f4] px-[22px] pb-14 pt-7`}
      style={{ fontFamily: "var(--font-figtree), system-ui, sans-serif" }}
    >
      <style>{`main:has([data-landing]){max-width:none;padding:0}`}</style>
      <div className="mx-auto max-w-[1000px]">
        <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0b3f2a] to-[#0e5a3a] px-[clamp(28px,6vw,64px)] py-[clamp(28px,6vw,64px)] text-[#f3faf5]">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-[90px] -top-[90px] h-[320px] w-[320px] rounded-full border border-white/[0.14] shadow-[0_0_0_46px_rgba(255,255,255,0.04),0_0_0_92px_rgba(255,255,255,0.03)]"
          />
          <span className="relative inline-flex items-center gap-[10px] text-[15px] font-semibold text-[#cfe8da]">
            <span aria-hidden="true" className="h-[3px] w-[28px] rounded-[3px] bg-[#f2b632]" />
            Écoles privées du Bénin
          </span>
          <h1
            className="relative mb-4 mt-[18px] text-[clamp(36px,6vw,64px)] font-extrabold leading-[1.1] tracking-[-0.02em]"
            style={headingFont}
          >
            Suivi des frais de scolarité
          </h1>
          <p className="relative mb-[30px] max-w-[34em] text-[clamp(17px,2vw,20px)] text-[#cfe3d7]">
            Gérez les frais de votre école : élèves, paiements, retards et relances WhatsApp, au même endroit.
          </p>
          <div className="relative z-[1] flex flex-wrap gap-3">
            <Link
              href="/connexion"
              className="inline-block rounded-[14px] bg-white px-[26px] py-[14px] text-[16px] font-semibold text-[#0b3f2a] transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#f2b632]"
            >
              Se connecter
            </Link>
            <Link
              href="/simulateur"
              className="inline-block rounded-[14px] border border-white/45 px-[26px] py-[14px] text-[16px] font-semibold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#f2b632]"
            >
              Calculer mon prix
            </Link>
          </div>
        </section>

        <div className="mt-[22px] grid grid-cols-1 gap-[18px] min-[821px]:grid-cols-3">
          {features.map((feature) => (
            <article
              key={feature.title}
              className="flex flex-col gap-[14px] rounded-[22px] border border-[#dce6df] bg-white p-[26px]"
            >
              <span className="grid h-[46px] w-[46px] place-items-center rounded-[14px] bg-[#e2f0e8] text-[#0e5a3a]">
                {feature.icon}
              </span>
              <h2 className="text-[22px] font-bold" style={headingFont}>
                {feature.title}
              </h2>
              <p className="text-[16px] text-[#51645a]">{feature.description}</p>
            </article>
          ))}
        </div>

        <aside className="mt-[18px] flex items-center gap-[18px] rounded-[22px] bg-[#e2f0e8] px-[26px] py-6">
          <span className="grid h-[46px] w-[46px] flex-none place-items-center rounded-[14px] bg-white text-[#0e5a3a]">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
          </span>
          <div>
            <h2 className="mb-1 text-[20px] font-bold" style={headingFont}>
              Pas encore de compte ?
            </h2>
            <p className="text-[16px] text-[#51645a]">
              Demandez au directeur de votre école ou à l&apos;administrateur de la plateforme de créer votre accès.
            </p>
          </div>
        </aside>

        <p className="mt-5 text-center text-xs text-[#51645a]">
          Conçu pour les écoles privées du Bénin · Heures affichées dans le fuseau Africa/Porto-Novo.
        </p>
      </div>
    </div>
  );
}
