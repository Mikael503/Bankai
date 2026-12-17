/**
 * Assemblage en lecture seule des données d'un parent. La fonction ne reçoit
 * que les lignes déjà filtrées par école et par numéro : elle ne décide jamais
 * de l'accès, elle met simplement en forme ce qui est autorisé.
 */
import { computeBalance } from "@/lib/domain/balance";
import type { ParentPortal, ParentPortalChild, ParentPortalPayment } from "./types";

export interface ParentPortalSource {
  school: { name: string; city: string; phone: string };
  students: Array<{ id: string; firstName: string; lastName: string; classId: string }>;
  classes: Array<{ id: string; name: string }>;
  academicYearLabel: string;
  installments: Array<{
    studentId: string;
    label: string;
    dueDate: string;
    amountXof: number;
    position: number;
  }>;
  adjustments: Array<{ studentId: string; amountXof: number }>;
  payments: Array<{
    id: string;
    studentId: string;
    paidAt: string;
    amountXof: number;
    method: string;
    status: string;
    reference: string | null;
  }>;
  receipts: Array<{ paymentId: string; token: string }>;
  today: string;
}

/** Enfant vu par le parent : soldes, prochaine échéance et paiements datés. */
export function buildParentPortal(source: ParentPortalSource): ParentPortal {
  const receiptByPayment = new Map(
    source.receipts.map((receipt) => [receipt.paymentId, receipt.token]),
  );

  const children: ParentPortalChild[] = source.students.map((student) => {
    const installments = source.installments
      .filter((item) => item.studentId === student.id)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.position - b.position);
    const adjustments = source.adjustments.filter((item) => item.studentId === student.id);
    const payments = source.payments
      .filter((item) => item.studentId === student.id)
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt));

    const balance = computeBalance(
      { installments, adjustments, payments },
      new Date(`${source.today}T12:00:00.000Z`),
      "Africa/Porto-Novo",
    );
    const nextDue =
      installments.find((item) => item.dueDate >= source.today) ?? null;

    const portalPayments: ParentPortalPayment[] = payments.map((payment) => ({
      id: payment.id,
      paidAt: payment.paidAt.slice(0, 10),
      amountXof: payment.amountXof,
      method: payment.method,
      status: payment.status,
      reference: payment.reference,
      receiptToken: receiptByPayment.get(payment.id) ?? null,
    }));

    return {
      studentId: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      className:
        source.classes.find((item) => item.id === student.classId)?.name ?? "",
      academicYearLabel: source.academicYearLabel,
      totalDueXof: balance.totalDueXof,
      paidTotalXof: balance.paidTotalXof,
      balanceXof: balance.balanceXof,
      overdueXof: balance.overdueXof,
      status: balance.status,
      nextDue: nextDue
        ? { label: nextDue.label, dueDate: nextDue.dueDate, amountXof: nextDue.amountXof }
        : null,
      payments: portalPayments,
    };
  });

  return { school: source.school, children };
}

/** Lien WhatsApp pré-rempli vers le parent, sans exposer le code ailleurs. */
export function parentWhatsAppLink(input: {
  phoneE164: string;
  code: string;
  parentUrl: string;
  schoolName: string;
}): string {
  const digits = input.phoneE164.replace(/\D/g, "");
  const message = [
    `${input.schoolName} : votre espace parent est prêt.`,
    `Lien : ${input.parentUrl}`,
    `Code : ${input.code}`,
    "Ce code est personnel, ne le partagez pas.",
  ].join(" ");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
