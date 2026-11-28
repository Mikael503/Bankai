import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { PrintButton } from "@/components/v2/PrintButton";
import { getSchoolData } from "@/lib/server/queries";
import { getV2Repository } from "@/lib/v2/repository";
import { formatFrenchDate, formatXof } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function RecusPage() {
  const { snapshot } = await getSchoolData();
  const v2 = await getV2Repository().getV2Snapshot(snapshot.school.id);
  const annual = [...(v2.annualInvoices ?? [])]
    .filter((invoice) => invoice.status === "paid" && invoice.paidAt)
    .sort((a, b) => (b.paidAt ?? "").localeCompare(a.paidAt ?? ""))[0];
  const legacy = [...v2.invoices]
    .filter((invoice) => invoice.status === "paid" && invoice.paidAt)
    .sort((a, b) => (b.paidAt ?? "").localeCompare(a.paidAt ?? ""))[0];
  const invoice = annual ?? legacy;

  return (
    <>
      <PageHeader title="Reçu d&apos;abonnement" subtitle="Document simplifié, non fiscal" backHref="/abonnement" />
      {!invoice ? (
        <section className="card">
          <p className="text-sm text-slate-600">Aucun reçu disponible pour le moment.</p>
        </section>
      ) : (
        <section className="card print:border-0">
          <h2 className="text-lg font-bold">Reçu simplifié — document non fiscal</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">École</dt>
              <dd className="font-semibold">{snapshot.school.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Année scolaire</dt>
              <dd className="font-semibold">
                {"academicYearLabel" in invoice && invoice.academicYearLabel
                  ? invoice.academicYearLabel
                  : v2.subscription?.academicYearLabel ?? "Non définie"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Période couverte</dt>
              <dd className="font-semibold">
                {formatFrenchDate(invoice.periodStart)} → {formatFrenchDate(invoice.periodEnd)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Date de paiement</dt>
              <dd className="font-semibold">{formatFrenchDate((invoice.paidAt ?? "").slice(0, 10))}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Montant payé</dt>
              <dd className="font-bold">{formatXof(invoice.amountXof)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Référence passerelle</dt>
              <dd className="font-semibold">{invoice.gatewayReference ?? "Non renseignée"}</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-slate-500">
            Ce reçu n&apos;est pas une facture fiscale. Il atteste du paiement de l&apos;abonnement annuel.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 print:hidden">
            <PrintButton />
            <Link className="btn-secondary" href="/abonnement">
              Retour à l&apos;abonnement
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
