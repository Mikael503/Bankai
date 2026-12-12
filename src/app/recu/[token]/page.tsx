import { notFound } from "next/navigation";
import { PrintButton } from "@/components/v2/PrintButton";
import { computeBalance } from "@/lib/domain/balance";
import { formatFrenchDate, formatXof, paymentMethodLabel } from "@/lib/ui";
import { getV2Repository } from "@/lib/v2/repository";
import type { PaymentMethod } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Reçu de paiement",
  robots: { index: false, follow: false },
};

const TIME_ZONE = "Africa/Porto-Novo";

export default async function PublicReceiptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  let receipt = null;
  try {
    receipt = await getV2Repository().getPublicReceipt(token);
  } catch {
    // Table absente ou service indisponible : on répond 404 sans exposer d'erreur.
    receipt = null;
  }
  if (!receipt) notFound();

  const balance = computeBalance(receipt.balanceInput, new Date(), TIME_ZONE);
  const cancelled = receipt.payment.status === "reversed";

  return (
    <article data-receipt="true" className="mx-auto max-w-xl">
      <header className="rounded-3xl bg-brand-600 px-6 py-6 text-on-brand print:bg-white print:text-ink">
        <p className="text-xs font-semibold uppercase tracking-wide text-on-brand/80 print:text-ink-muted">
          Reçu de paiement
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight">
          {receipt.school.name}
        </h1>
        <p className="mt-1 text-sm text-on-brand/90 print:text-ink-muted">
          {[receipt.school.city, receipt.school.phone].filter(Boolean).join(" · ")}
        </p>
      </header>

      <section className="card mt-4 print:border-0 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-ink-muted">Numéro de reçu</p>
            <p className="font-display text-xl font-semibold text-ink">{receipt.receipt.number}</p>
          </div>
          <span
            className={`badge ${cancelled ? "bg-late-bg text-late-fg" : "bg-paid-bg text-paid-fg"}`}
          >
            {cancelled ? "Paiement annulé" : "Payé"}
          </span>
        </div>

        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">Élève</dt>
            <dd className="font-semibold text-ink">
              {receipt.student.firstName} {receipt.student.lastName}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Classe</dt>
            <dd className="font-semibold text-ink">{receipt.className || "Non renseignée"}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Date du paiement</dt>
            <dd className="font-semibold text-ink">{formatFrenchDate(receipt.payment.paidAt)}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Mode de paiement</dt>
            <dd className="font-semibold text-ink">
              {paymentMethodLabel(receipt.payment.method as PaymentMethod)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Montant payé</dt>
            <dd className="font-display text-2xl font-semibold text-ink">
              {formatXof(receipt.payment.amountXof)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Solde restant</dt>
            <dd className="font-semibold text-ink">{formatXof(balance.balanceXof)}</dd>
          </div>
          {receipt.payment.reference ? (
            <div className="sm:col-span-2">
              <dt className="text-ink-muted">Référence</dt>
              <dd className="font-semibold text-ink">{receipt.payment.reference}</dd>
            </div>
          ) : null}
        </dl>

        {cancelled ? (
          <p className="mt-4 rounded-xl bg-late-bg px-3 py-2 text-sm text-late-fg">
            Ce paiement a été annulé par l&apos;école. Le reçu reste consultable comme trace.
          </p>
        ) : null}

        <p className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
          Document non fiscal. Il atteste du paiement des frais de scolarité auprès de
          l&apos;établissement {receipt.school.name}.
          {receipt.school.directorName ? ` Direction : ${receipt.school.directorName}.` : ""}
        </p>

        <div className="mt-4 flex flex-wrap gap-2 print:hidden">
          <PrintButton label="Imprimer ou enregistrer en PDF" />
        </div>
      </section>

      <p className="mt-4 text-center text-xs text-ink-muted print:hidden">
        Reçu émis par SchoolHub.
      </p>
    </article>
  );
}
