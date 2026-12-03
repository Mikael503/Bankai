import Link from "next/link";

export const metadata = { title: "Politique de confidentialité" };

export default function PrivacyPage() {
  return (
    <div className="mx-auto mt-6 max-w-xl">
      <h1 className="font-display text-3xl font-semibold">Politique de confidentialité</h1>
      <div className="mt-4 space-y-4 rounded-3xl border border-line bg-card p-6 text-sm leading-relaxed text-ink">
        <p>
          Les données collectées servent uniquement au fonctionnement du service : gestion des
          élèves, des classes, des frais, des paiements et des relances WhatsApp.
        </p>
        <p>
          Les données des élèves sont des données de mineurs. Elles ne sont jamais exposées
          publiquement et ne sont jamais incluses dans les e-mails d&apos;inscription, de rappel
          d&apos;essai ou d&apos;avertissement de suppression.
        </p>
        <p>
          Chaque école ne voit que ses propres données. L&apos;accès est limité aux comptes
          rattachés à l&apos;école et, pour l&apos;administration technique, aux comptes
          plateforme habilités.
        </p>
        <p>
          Les numéros de téléphone, les corps de message et les secrets ne sont jamais écrits en
          clair dans les journaux applicatifs.
        </p>
        <p>
          Après la fin de l&apos;essai, les données sont conservées 60 jours pour permettre la
          récupération en cas de paiement de la licence. Elles sont ensuite supprimées
          définitivement, sauf si l&apos;école a réglé sa licence.
        </p>
        <p>
          Les e-mails applicatifs sont envoyés par Brevo. La confirmation d&apos;adresse est
          gérée par Supabase Auth.
        </p>
        <p>
          Pour exercer un droit d&apos;accès, de rectification ou de suppression, l&apos;école
          peut exporter ou supprimer ses données depuis l&apos;application, ou contacter
          l&apos;administration de la plateforme.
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
