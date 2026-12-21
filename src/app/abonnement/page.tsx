import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { CheckoutButton } from "@/components/v2/CheckoutButton";
import { RefundButton } from "@/components/v2/RefundButton";
import { dateInTimeZone } from "@/lib/domain/dates";
import { getSchoolData } from "@/lib/server/queries";
import { readAnnualConfig } from "@/lib/v2/annual-pricing";
import { isRefundEligible } from "@/lib/v2/annual-status";
import { readV2Config } from "@/lib/v2/config";
import { defaultPricePlan } from "@/lib/v2/licence";
import { getV2Repository } from "@/lib/v2/repository";
import { droitsParStatut, effectiveStatus, type AccessStatus } from "@/lib/v2/status-rights";
import { formatFrenchDate, formatXof } from "@/lib/ui";

export const dynamic = "force-dynamic";

const statusLabels: Record<AccessStatus, string> = {
  essai: "Essai gratuit",
  actif: "Actif",
  grace: "En retard",
  lecture_seule: "Lecture seule",
};

function addDays(date: string, days: number): string {
  const value = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export default async function AbonnementPage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string; status?: string }>;
}) {
  const { snapshot } = await getSchoolData();
  const repository = getV2Repository();
  const v2 = await repository.getV2Snapshot(snapshot.school.id);
  const config = readV2Config();
  const settings = v2.annualSettings ?? readAnnualConfig();
  const plan = v2.pricePlan ?? defaultPricePlan();
  const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");

  const licencePaidAt = snapshot.school.licencePaidAt ?? null;
  const maintenanceDueAt = snapshot.school.maintenanceDueAt ?? null;
  const trialEndsAt = snapshot.school.trialEndsAt ?? null;

  const status = effectiveStatus({
    status: snapshot.school.subscriptionStatus,
    trialEndsAt,
    periodEnd: v2.subscription?.periodEnd ?? null,
    today,
    graceDays: v2.platformSettings.graceDays ?? config.graceDays,
  });
  const rights = droitsParStatut(status);

  const annualInvoices = [...(v2.annualInvoices ?? [])].sort((a, b) =>
    b.periodStart.localeCompare(a.periodStart),
  );
  const legacyInvoices = [...v2.invoices].sort((a, b) =>
    b.periodStart.localeCompare(a.periodStart),
  );
  const invoices = [...annualInvoices, ...legacyInvoices].sort((a, b) =>
    b.periodStart.localeCompare(a.periodStart),
  );

  const dueInvoice = annualInvoices.find(
    (invoice) =>
      (invoice.invoiceKind === "licence" || invoice.invoiceKind === "maintenance")
      && invoice.status === "due",
  );
  const paidLicenceInvoice = annualInvoices.find(
    (invoice) => invoice.invoiceKind === "licence" && invoice.status === "paid",
  );
  const maintenanceDue = Boolean(maintenanceDueAt) && today >= maintenanceDueAt!.slice(0, 10);
  const amountDue = dueInvoice?.amountXof
    ?? (!licencePaidAt ? plan.licenceXof : maintenanceDue ? plan.maintenanceXof : 0);
  const checkoutLabel = dueInvoice
    ? "Payer la facture due"
    : !licencePaidAt
      ? "Régler la licence"
      : "Régler la maintenance";

  const nextDue = !licencePaidAt
    ? null
    : maintenanceDueAt;
  const refundUntil = paidLicenceInvoice?.paidAt
    ? addDays(paidLicenceInvoice.paidAt, settings.refundDays)
    : null;
  const refundEligible = paidLicenceInvoice?.paidAt
    ? isRefundEligible({ paidAt: paidLicenceInvoice.paidAt, today, refundDays: settings.refundDays })
    : false;

  const params = await searchParams;
  const mockMode = config.paymentGateway === "mock";
  const paymentStatus = (params.status ?? "").toLowerCase();
  const paymentConfirmed = params.paid === "1" && (!paymentStatus || paymentStatus === "approved");
  const paymentStatusLabel =
    paymentStatus === "pending"
      ? "en attente"
      : paymentStatus === "declined"
        ? "refusé"
        : paymentStatus === "canceled"
          ? "annulé"
          : "non confirmé";

  return (
    <>
      <PageHeader
        title="Abonnement"
        subtitle="Licence unique, maintenance annuelle et factures"
        backHref="/"
      />

      {rights.estEnLectureSeule && (
        <div role="alert" className="rounded-lg bg-late-bg p-3 text-sm text-late-fg">
          Lecture seule : consultation et export uniquement. Réglez la licence pour
          retrouver toutes les fonctionnalités et les relances WhatsApp.
        </div>
      )}
      {status === "essai" && (
        <div role="status" className="rounded-lg bg-brand-50 p-3 text-sm text-brand-700">
          Essai gratuit en cours. Les relances WhatsApp sont disponibles après la
          souscription.
        </div>
      )}
      {status === "grace" && (
        <div role="alert" className="rounded-lg bg-partial-bg p-3 text-sm text-partial-fg">
          Maintenance en retard : l&apos;accès complet reste ouvert pendant le délai de grâce.
        </div>
      )}
      {paymentConfirmed && (
        <p role="status" className="rounded-lg bg-brand-50 p-3 text-sm text-brand-700">
          Paiement enregistré.
        </p>
      )}
      {params.paid === "1" && !paymentConfirmed && (
        <p role="status" className="rounded-lg bg-late-bg p-3 text-sm text-late-fg">
          Paiement {paymentStatusLabel}. La facture reste à régler tant que la confirmation
          n&apos;est pas reçue.
        </p>
      )}

      <section className="card mt-4">
        <h2 className="font-bold">Situation actuelle</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">Statut</dt>
            <dd className="font-semibold">{statusLabels[status]}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Licence</dt>
            <dd className="font-semibold">
              {licencePaidAt
                ? `Réglée le ${formatFrenchDate(licencePaidAt.slice(0, 10))}`
                : "Non réglée"}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Maintenance</dt>
            <dd className="font-semibold">
              {maintenanceDueAt
                ? `Prochaine échéance le ${formatFrenchDate(maintenanceDueAt)}`
                : "À partir de la 2e année"}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Fin d&apos;essai</dt>
            <dd className="font-semibold">
              {trialEndsAt ? formatFrenchDate(trialEndsAt) : "Démarre à la confirmation"}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-ink-muted">
          Date civile du jour : {formatFrenchDate(today)} (Africa/Porto-Novo).
        </p>
      </section>

      <section className="card mt-4">
        <h2 className="font-bold">Tarif</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">Licence unique</dt>
            <dd className="font-semibold">{formatXof(plan.licenceXof)}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Maintenance</dt>
            <dd className="font-semibold">
              {formatXof(plan.maintenanceXof)} / an, dès la 2e année
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Plan</dt>
            <dd className="font-semibold">Version {plan.version}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Montant à régler</dt>
            <dd className="font-semibold">
              {amountDue > 0 ? formatXof(amountDue) : "Aucun"}
            </dd>
          </div>
        </dl>
        {amountDue > 0 && (
          <div className="mt-4">
            <CheckoutButton label={checkoutLabel} />
          </div>
        )}
        {mockMode && amountDue > 0 && (
          <p className="mt-2 text-xs text-partial-fg">
            Passerelle mock : aucun paiement réel n&apos;est effectué.
          </p>
        )}
        {refundEligible && refundUntil && paidLicenceInvoice && (
          <div className="mt-4">
            <p className="text-sm text-ink">
              Remboursement possible jusqu&apos;au {formatFrenchDate(refundUntil)}.
            </p>
            {!paidLicenceInvoice.refundRequestedAt ? (
              <RefundButton invoiceId={paidLicenceInvoice.id} />
            ) : (
              <p className="text-sm text-brand-700">Demande de remboursement enregistrée.</p>
            )}
          </div>
        )}
      </section>

      <section className="card mt-4">
        <h2 className="font-bold">Factures</h2>
        {invoices.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">Aucune facture pour le moment.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {invoices.map((invoice) => (
              <li key={invoice.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {"invoiceKind" in invoice && invoice.invoiceKind
                    ? `${invoice.invoiceKind === "licence" ? "Licence" : invoice.invoiceKind === "maintenance" ? "Maintenance" : "Annuel"} · `
                    : ""}
                  {formatFrenchDate(invoice.periodStart)} → {formatFrenchDate(invoice.periodEnd)}
                  <br />
                  <span className="text-xs text-ink-muted">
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
        {nextDue && (
          <p className="mt-3 text-xs text-ink-muted">
            Prochaine maintenance : {formatFrenchDate(nextDue)}.
          </p>
        )}
      </section>

      <Link className="btn-secondary mt-4 inline-block" href="/">
        Retour à l&apos;accueil
      </Link>
    </>
  );
}
