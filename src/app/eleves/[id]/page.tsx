import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { ParentAccessPanel, type GuardianAccessRow } from "@/components/parent/ParentAccessPanel";
import { StudentActions } from "@/components/StudentActions";
import { ReceiptLinkButton } from "@/components/v2/ReceiptLinkButton";
import { computeBalance } from "@/lib/domain/balance";
import { allocatePaymentsToInstallments } from "@/lib/domain/installments";
import { formatFrenchDate, formatFrenchDateTime, formatXof, paymentMethodLabel, reminderLabel, statusClass } from "@/lib/ui";
import { getSchoolData } from "@/lib/server/queries";
import { getV2Repository } from "@/lib/v2/repository";
import type { Payment } from "@/lib/types";

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { snapshot } = await getSchoolData();
  const student = snapshot.students.find((item) => item.id === id && item.schoolId === snapshot.school.id);
  if (!student) notFound();

  const installments = snapshot.installments
    .filter((item) => item.studentId === id)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.position - b.position);
  const adjustments = snapshot.adjustments.filter((item) => item.studentId === id);
  const payments = snapshot.payments
    .filter((item) => item.studentId === id)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const reminders = snapshot.reminders.filter((item) => item.studentId === id);
  const guardians = snapshot.guardians.filter((item) => item.studentId === id);
  const validPayments = payments.filter((payment) => payment.status === "valid");
  const balance = computeBalance({ installments, adjustments, payments }, new Date(), "Africa/Porto-Novo");
  const allocated = allocatePaymentsToInstallments(installments, balance.paidTotalXof);
  const className = snapshot.classes.find((item) => item.id === student.classId)?.name ?? "—";
  const v2 = await getV2Repository().getV2Snapshot(snapshot.school.id);
  const parentAccess = await getV2Repository().listParentAccess(snapshot.school.id);
  const accessByGuardian = new Map(parentAccess.map((item) => [item.guardianId, item]));
  const accessRows: GuardianAccessRow[] = guardians.map((guardian) => {
    const access = accessByGuardian.get(guardian.id);
    return {
      guardianId: guardian.id,
      fullName: guardian.fullName,
      phoneLabel: guardian.phoneRaw || "Numéro non renseigné",
      isPrimary: guardian.isPrimary,
      status: !access ? "none" : access.revokedAt ? "revoked" : "active",
      lastUsedAt: access?.lastUsedAt ?? null,
      phoneValid: Boolean(guardian.phoneE164),
    };
  });
  const guardianIds = new Set(guardians.map((item) => item.id));
  const inboundMessages = v2.inboundMessages
    .filter((item) => guardianIds.has(item.guardianId))
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));

  return (
    <>
      <PageHeader
        title={`${student.firstName} ${student.lastName}`}
        subtitle={`${className} · ${student.status === "active" ? "Élève actif" : "Élève archivé"}`}
        backHref="/eleves"
        action={<span className={`badge ${statusClass(balance.status)}`}>{balance.status}</span>}
      />

      <section className="card">
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div><span className="text-ink-muted">Dû total</span><p className="font-semibold">{formatXof(balance.totalDueXof)}</p></div>
          <div><span className="text-ink-muted">Payé total</span><p className="font-semibold">{formatXof(balance.paidTotalXof)}</p></div>
          <div><span className="text-ink-muted">Solde</span><p className="font-semibold">{formatXof(balance.balanceXof)}</p></div>
          <div><span className="text-ink-muted">En retard</span><p className="font-semibold text-late-fg">{formatXof(balance.overdueXof)}</p></div>
        </div>
        {guardians.length > 0 ? (
          <p className="mt-3 border-t border-line pt-3 text-xs text-ink-muted">
            Parent : {guardians.map((item) => `${item.fullName}${item.whatsappConsent ? " (WhatsApp ✓)" : " (consentement manquant)"}`).join(" · ")}
          </p>
        ) : null}
      </section>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Link className="btn-primary" href={`/paiements/nouveau?studentId=${student.id}`}>Nouveau paiement</Link>
        <Link className="btn-secondary" href={`/eleves/${student.id}/modifier`}>Modifier</Link>
      </div>

      <ParentAccessPanel rows={accessRows} />

      <section className="card mt-4">
        <h2 className="font-bold">Échéancier</h2>
        {installments.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">Aucune échéance générée.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {installments.map((item) => (
              <li key={item.id} className="flex justify-between py-2">
                <span>{item.label} · {formatFrenchDate(item.dueDate)}</span>
                <span className="text-right">
                  <strong>{formatXof(item.amountXof)}</strong>
                  <br />
                  <span className="text-xs text-ink-muted">{formatXof(allocated[item.id] ?? 0)} imputés</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card mt-4">
        <h2 className="font-bold">Paiements</h2>
        {payments.length === 0 ? <p className="mt-2 text-sm text-ink-muted">Aucun paiement.</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {payments.map((payment: Payment) => (
              <li key={payment.id} className="py-2">
                <div className="flex justify-between">
                  <span>{formatFrenchDate(payment.paidAt)} · {paymentMethodLabel(payment.method)}</span>
                  <strong className={payment.status === "reversed" ? "text-ink-muted line-through" : ""}>{formatXof(payment.amountXof)}</strong>
                </div>
                {payment.status === "reversed" ? (
                  <p className="text-xs text-late-fg">Annulé : {payment.reversalReason}</p>
                ) : null}
                {payment.reference ? <p className="text-xs text-ink-muted">Réf. {payment.reference}</p> : null}
                {payment.status === "valid" ? (
                  <div className="mt-1 flex justify-end">
                    <ReceiptLinkButton paymentId={payment.id} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {validPayments.length > 0 ? <StudentActions payments={validPayments} /> : null}
      </section>

      {adjustments.length > 0 ? (
        <section className="card mt-4">
          <h2 className="font-bold">Ajustements</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {adjustments.map((item) => (
              <li key={item.id} className="flex justify-between py-2">
                <span>{item.reason}</span>
                <strong>{formatXof(item.amountXof)}</strong>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card mt-4">
        <h2 className="font-bold">Rappels ouverts</h2>
        {reminders.length === 0 ? <p className="mt-2 text-sm text-ink-muted">Aucun rappel ouvert.</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {reminders.map((item) => (
              <li key={item.id} className="py-2">
                <div className="flex justify-between">
                  <span>{reminderLabel(item.ruleKey)}</span>
                  <span className={item.confirmedSentAt ? "text-brand-700" : "text-partial-fg"}>
                    {item.confirmedSentAt ? "Envoyé" : "À confirmer"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{item.messageText}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card mt-4">
        <h2 className="font-bold">Messages reçus</h2>
        {inboundMessages.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">Aucun message reçu du parent.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {inboundMessages.map((item) => (
              <li key={item.id} className="py-2">
                <p className="text-xs text-ink-muted">
                  {formatFrenchDateTime(item.receivedAt, "Africa/Porto-Novo")}
                  {item.isOptOut ? " · Désabonnement" : ""}
                </p>
                <p className="mt-1">{item.body.slice(0, 300)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <StudentActions studentId={student.id} archived={student.status === "left"} />
    </>
  );
}
