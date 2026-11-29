import Link from "next/link";

const features = [
  {
    title: "Suivi des paiements",
    description: "Échéances, soldes et encaissements en FCFA entiers, par classe et par élève.",
  },
  {
    title: "Relances WhatsApp",
    description: "Rappels automatiques aux parents, avec consentement, plafonds et suivi des livraisons.",
  },
  {
    title: "Abonnement annuel",
    description: "Un forfait par année scolaire, calculé selon l'effectif. 30 jours d'essai pour démarrer.",
  },
];

export function LandingPage() {
  return (
    <div className="space-y-5">
      <section className="card">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
          Écoles privées du Bénin
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Suivi des frais de scolarité
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          Gérez les frais de votre école : élèves, paiements, retards et relances WhatsApp, au même endroit.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link className="btn-primary" href="/connexion">Se connecter</Link>
          <Link className="btn-secondary" href="/simulateur">Calculer mon prix</Link>
        </div>
      </section>

      <section aria-label="Fonctionnalités" className="grid gap-3">
        {features.map((feature) => (
          <div key={feature.title} className="card">
            <h2 className="font-bold">{feature.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{feature.description}</p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-bold">Pas encore de compte ?</h2>
        <p className="mt-1 text-sm text-slate-600">
          Demandez au directeur de votre école ou à l&apos;administrateur de la plateforme de créer votre accès.
        </p>
      </section>

      <p className="pb-4 text-center text-xs text-slate-500">
        Conçu pour les écoles privées du Bénin · Heures affichées dans le fuseau Africa/Porto-Novo.
      </p>
    </div>
  );
}
