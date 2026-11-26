import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { CheckoutButton } from "@/components/v2/CheckoutButton";
import { dateInTimeZone } from "@/lib/domain/dates";
import { isDemoMode } from "@/lib/repository";
import { getSchoolData } from "@/lib/server/queries";
import { readV2Config } from "@/lib/v2/config";
import { getV2Repository } from "@/lib/v2/repository";
import { advanceSubscription } from "@/lib/v2/subscription";
import { formatFrenchDate, formatXof } from "@/lib/ui";

export const dynamic = "force-dynamic";

const statusLabels: Record<string, string> = {
  trial: "Essai",
  active: "Actif",
  past_due: "En retard",
  suspended: "Suspendu",
};

export default async function AbonnementPage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string }>;
}) {
  const { snapshot } = await getSchoolData();
  const config = readV2Config();
  const v2 = await getV2Repository().getV2Snapshot(snapshot.school.id);
  const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
  const access = advanceSubscription(
    {
      subscriptionStatus: snapshot.school.subscriptionStatus ?? "trial",
      trialEndsAt: snapshot.school.trialEndsAt ?? null,
    },
    today,
    v2.platformSettings.graceDays ?? config.graceDays,
  );
  const params = await searchParams;
  const invoices = [...v2.invoices].sort((a, b) => b.periodStart.localeCompare(a.periodStart));
  const dueInvoice = invoices.find((item) => item.status === "due");
  const nextDue = snapshot.school.trialEndsAt ?? dueInvoice?.periodEnd ?? null;
  const mockMode = config.paymentGateway === "mock" || isDemoMode();

  return (
    <>
      <PageHeader
        title="Abonnement"
        subtitle="Statut du compte, factures et renouvellement"
        backHref="/"
      />

      {access.readOnly && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          Lecture seule : contacts et envois automatiques suspendus. Régularisez l&apos;abonnement pour reprendre.
        </div>
      )}
      {access.status === "past_due" && (
        <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Abonnement en retard : les envois automatiques sont arrêtés pendant le délai de grâce.
        </div>
      )}
      {params.paid === "1" && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          Paiement enregistré.
        </p>
      )}

      <section className="card mt-4">
        <h2 className="font-bold">Situation actuelle</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Statut</dt>
            <dd className="font-semibold">{statusLabels[access.status] ?? access.status}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Prochaine échéance</dt>
            <dd className="font-semibold">{nextDue ? formatFrenchDate(nextDue) : "Non définie"}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Délai de grâce</dt>
            <dd className="font-semibold">{v2.platformSettings.graceDays ?? config.graceDays} jour(s)</dd>
          </div>
          <div>
            <dt className="text-slate-500">Tarif mensuel</dt>
            <dd className="font-semibold">
              {config.subscriptionPriceXof > 0 ? formatXof(config.subscriptionPriceXof) : "Non tarifé"}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-slate-500">
          Date civile du jour : {formatFrenchDate(today)} (Africa/Porto-Novo).
        </p>
      </section>

      <section className="card mt-4">
        <h2 className="font-bold">Factures</h2>
        {invoices.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Aucune facture pour le moment.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {invoices.map((invoice) => (
              <li key={invoice.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {formatFrenchDate(invoice.periodStart)} → {formatFrenchDate(invoice.periodEnd)}
                  <br />
                  <span className="text-xs text-slate-500">
                    {invoice.status === "paid" ? "Payée" : invoice.status === "due" ? "À régler" : "Annulée"}
                    {invoice.paidAt ? ` le ${formatFrenchDate(invoice.paidAt.slice(0, 10))}` : ""}
                  </span>
                </span>
                <span className="font-semibold">
                  {invoice.amountXof > 0 ? formatXof(invoice.amountXof) : "Non tarifé"}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <CheckoutButton label={dueInvoice ? "Payer la facture due" : "Payer maintenant"} />
        </div>
        {mockMode && (
          <p className="mt-2 text-xs text-amber-800">
            {isDemoMode()
              ? "Mode démonstration : le paiement est simulé, aucun débit n'est effectué."
              : "Passerelle mock : aucun paiement réel n'est effectué."}
          </p>
        )}
      </section>

      <Link className="btn-secondary mt-4 inline-block" href="/">
        Retour à l&apos;accueil
      </Link>
    </>
  );
}
