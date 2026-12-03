import Link from "next/link";

export const metadata = { title: "Conditions d'utilisation" };

export default function TermsPage() {
  return (
    <div className="mx-auto mt-6 max-w-xl">
      <h1 className="font-display text-3xl font-semibold">Conditions d&apos;utilisation</h1>
      <div className="mt-4 space-y-4 rounded-3xl border border-line bg-card p-6 text-sm leading-relaxed text-ink">
        <p>
          Le service « SchoolHub » est destiné aux écoles privées du Bénin.
          Il permet de suivre les élèves, les frais de scolarité, les paiements et les relances
          WhatsApp.
        </p>
        <p>
          L&apos;école qui crée un compte est responsable des informations qu&apos;elle saisit et
          de l&apos;usage qu&apos;elle fait des données de ses élèves et de leurs parents. Elle
          s&apos;engage à disposer des autorisations nécessaires, notamment pour les relances
          WhatsApp.
        </p>
        <p>
          L&apos;essai gratuit dure 30 jours à compter de la confirmation de l&apos;adresse
          e-mail. Pendant l&apos;essai, les relances WhatsApp ne sont pas disponibles. Après
          l&apos;essai, le compte passe en lecture seule tant que la licence n&apos;est pas
          réglée.
        </p>
        <p>
          La licence est un paiement unique de 100 000 FCFA. La maintenance annuelle de
          30 000 FCFA s&apos;applique à partir de la deuxième année.
        </p>
        <p>
          En cas de non-paiement, les données sont conservées 60 jours après la fin de
          l&apos;essai, puis supprimées définitivement. Un paiement avant l&apos;échéance annule
          la suppression et réactive immédiatement le compte.
        </p>
        <p>
          L&apos;utilisateur s&apos;engage à ne pas partager ses identifiants et à signaler toute
          utilisation non autorisée.
        </p>
      </div>
      <p className="mt-4 text-center text-sm">
        <Link className="font-semibold text-brand-600 underline" href="/">
          Retour à l&apos;accueil
        </Link>
      </p>
    </div>
  );
}
