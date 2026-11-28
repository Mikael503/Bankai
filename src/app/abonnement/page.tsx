import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { CheckoutButton } from "@/components/v2/CheckoutButton";
import { RefundButton } from "@/components/v2/RefundButton";
import { dateInTimeZone } from "@/lib/domain/dates";
import { isDemoMode } from "@/lib/repository";
import { getSchoolData } from "@/lib/server/queries";
import { annualPeriod, inspectAnnualCheckout } from "@/lib/v2/annual-checkout";
import { annualStatusLabels } from "@/lib/v2/annual-labels";
import { priceForStudents, readAnnualConfig } from "@/lib/v2/annual-pricing";
import { annualAccess, isRefundEligible } from "@/lib/v2/annual-status";
import { readV2Config } from "@/lib/v2/config";
import { getV2Repository } from "@/lib/v2/repository";
import type { V21SubscriptionStatus } from "@/lib/v2/types";
import { formatFrenchDate, formatXof } from "@/lib/ui";

export const dynamic = "force-dynamic";

function addDays(date: string, days: number): string {
  const value = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export default async function AbonnementPage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string }>;
}) {
  const { snapshot } = await getSchoolData();
  const config = readV2Config();
  const repository = getV2Repository();
  const v2 = await repository.getV2Snapshot(snapshot.school.id);
  const settings = v2.annualSettings ?? readAnnualConfig();
  const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
  const subscription = v2.subscription ?? null;
  const access = annualAccess({
    status: subscription?.status ?? (snapshot.school.subscriptionStatus as V21SubscriptionStatus),
    trialEndsAt: subscription?.trialEndsAt ?? snapshot.school.trialEndsAt ?? null,
    periodEnd: subscription?.periodEnd ?? null,
    today,
    trialDays: settings.trialDays,
    graceDays: settings.graceDays,
    renewalNoticeDays: settings.renewalNoticeDays,
  });

  const annualInvoices = [...(v2.annualInvoices ?? [])].sort((a, b) =>
    b.periodStart.localeCompare(a.periodStart),
  );
  const legacyInvoices = [...v2.invoices].sort((a, b) =>
    b.periodStart.localeCompare(a.periodStart),
  );
  const invoices = [...annualInvoices, ...legacyInvoices].sort((a, b) =>
    b.periodStart.localeCompare(a.periodStart),
  );
  const dueInvoice = annualInvoices.find((item) => item.status === "due")
    ?? legacyInvoices.find((item) => item.status === "due");
  const periodLabel = subscription?.academicYearLabel ?? annualPeriod(today).label;
  const checkoutForCurrentYear = inspectAnnualCheckout(annualInvoices, periodLabel);
  const paidAnnualInvoice = annualInvoices.find(
    (item) => item.status === "paid" && item.paidAt,
  );
  const nextDue = subscription?.periodEnd ?? snapshot.school.trialEndsAt ?? dueInvoice?.periodEnd ?? null;
  const annualAmount = subscription?.billedAmountXof ?? dueInvoice?.amountXof ?? null;
  const actualStudents = await repository.countActiveStudents(snapshot.school.id);
  const estimated = priceForStudents({ students: actualStudents, ...settings });
  const billedStudents = subscription?.billedStudents ?? annualInvoices[0]?.billedStudents ?? null;
  const unitPriceXof = annualInvoices.find((item) => item.unitPriceXof > 0)?.unitPriceXof
    ?? settings.pricePerStudentAnnualXof;
  const hasBracketAlert = (v2.billingAlerts ?? []).some(
    (alert) => !subscription || alert.academicYearLabel === subscription.academicYearLabel,
  );
  const refundUntil = paidAnnualInvoice?.paidAt
    ? addDays(paidAnnualInvoice.paidAt, settings.refundDays)
    : null;
  const refundEligible = paidAnnualInvoice?.paidAt
    ? isRefundEligible({ paidAt: paidAnnualInvoice.paidAt, today, refundDays: settings.refundDays })
    : false;
  const params = await searchParams;
  const mockMode = config.paymentGateway === "mock" || isDemoMode();

  return (
    <>
      <PageHeader
        title="Abonnement"
        subtitle="Statut du compte, factures et renouvellement annuel"
        backHref="/"
      />

      {access.readOnly && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          Lecture seule : contacts et envois automatiques suspendus. Régularisez l&apos;abonnement pour reprendre immédiatement.
        </div>
      )}
      {access.status === "past_due" && (
        <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Abonnement en retard : accès complet et envois actifs pendant le délai de grâce.
        </div>
      )}
      {hasBracketAlert && (
        <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Votre effectif dépasse de plus de 20 % la tranche facturée. Aucun supplément ne sera demandé cette année.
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
            <dd className="font-semibold">{annualStatusLabels[access.status]}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Prochaine échéance</dt>
            <dd className="font-semibold">{nextDue ? formatFrenchDate(nextDue) : "Non définie"}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Tarif annuel</dt>
            <dd className="font-semibold">
              {annualAmount && annualAmount > 0 ? formatXof(annualAmount) : "Non tarifé"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Effectif actuel</dt>
            <dd className="font-semibold">{actualStudents} élève(s)</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-slate-500">
          Date civile du jour : {formatFrenchDate(today)} (Africa/Porto-Novo).
        </p>
      </section>

      <section className="card mt-4">
        <h2 className="font-bold">Détail de l&apos;abonnement annuel</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Année scolaire</dt>
            <dd className="font-semibold">{subscription?.academicYearLabel ?? "Non définie"}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Effectif facturé</dt>
            <dd className="font-semibold">
              {billedStudents !== null ? `${billedStudents} élève(s)` : "Non défini"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Prix unitaire figé</dt>
            <dd className="font-semibold">{formatXof(unitPriceXof)} / élève / an</dd>
          </div>
          <div>
            <dt className="text-slate-500">Prix estimé à l&apos;effectif actuel</dt>
            <dd className="font-semibold">{formatXof(estimated.amountXof)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-emerald-800">
          Aucun supplément en cours d&apos;année : le prix reste figé jusqu&apos;au renouvellement.
        </p>
        {refundEligible && refundUntil && (
          <div className="mt-2">
            <p className="text-sm text-slate-700">
              Remboursement possible jusqu&apos;au {formatFrenchDate(refundUntil)}.
            </p>
            {!paidAnnualInvoice?.refundRequestedAt && (
              <RefundButton invoiceId={paidAnnualInvoice!.id} />
            )}
            {paidAnnualInvoice?.refundRequestedAt && (
              <p className="text-sm text-emerald-800">Demande de remboursement enregistrée.</p>
            )}
          </div>
        )}
        {paidAnnualInvoice && (
          <Link className="btn-secondary mt-4 inline-block" href="/abonnement/recus">
            Voir le reçu
          </Link>
        )}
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
                  {"academicYearLabel" in invoice && invoice.academicYearLabel
                    ? `${invoice.academicYearLabel} · `
                    : ""}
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
        {checkoutForCurrentYear.kind !== "paid" && (
          <div className="mt-4">
            <CheckoutButton label={dueInvoice ? "Payer la facture due" : "Payer maintenant"} />
          </div>
        )}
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
