import { computeBalance } from "@/lib/domain/balance";
import { dateInTimeZone, formatFrenchDate } from "@/lib/domain/dates";
import { remainingByInstallment } from "@/lib/domain/installments";
import { formatAmountValue, sumXof } from "@/lib/domain/money";
import type { MessageTemplateDraft } from "./gateways/whatsapp";
import type { OutboxMessage, V2RuleKey, V2Snapshot } from "./types";

export const BUSINESS_TIME_ZONE = "Africa/Porto-Novo";

/**
 * Ordre documenté des variables des quatre modèles approuvés (docs/whatsapp-templates.md).
 * Utilisé quand la ligne `message_templates` de l'école ne précise pas ses variables.
 */
export const META_DEFAULT_VARIABLES: Record<V2RuleKey, string[]> = {
  before_due: ["parent", "ecole", "montant", "eleve", "classe", "echeance"],
  due_day: ["parent", "montant", "eleve", "classe", "ecole"],
  late: ["parent", "montant", "eleve", "classe", "ecole"],
  receipt: ["ecole", "montant", "date", "eleve", "solde", "lien"],
};

function receiptPaymentId(message: OutboxMessage): string | null {
  if (!message.idempotencyKey.startsWith("receipt:")) return null;
  const id = message.idempotencyKey.slice("receipt:".length);
  return id.length > 0 ? id : null;
}

function receiptUrlFromText(text: string): string {
  const match = text.match(/https?:\/\/\S+/);
  return match ? match[0].replace(/[).,;]+$/, "") : "";
}

function resolveVariables(
  snapshot: V2Snapshot,
  message: OutboxMessage,
  now: Date,
): Record<string, string> | null {
  const student = snapshot.students.find((item) => item.id === message.studentId);
  if (!student) return null;

  const guardian =
    snapshot.guardians.find((item) => item.id === message.guardianId)
    ?? snapshot.guardians.find((item) => item.studentId === student.id && item.isPrimary)
    ?? snapshot.guardians.find((item) => item.studentId === student.id);
  if (!guardian) return null;

  const timeZone = BUSINESS_TIME_ZONE;
  const today = dateInTimeZone(now, timeZone);
  const className = snapshot.classes.find((item) => item.id === student.classId)?.name ?? "";
  const studentInstallments = snapshot.installments.filter(
    (item) => item.studentId === student.id,
  );
  const validPayments = snapshot.payments.filter(
    (payment) => payment.studentId === student.id && payment.status === "valid",
  );
  const balance = computeBalance(
    {
      installments: studentInstallments,
      adjustments: snapshot.adjustments.filter((item) => item.studentId === student.id),
      payments: validPayments,
    },
    now,
    timeZone,
  );
  const installment = message.installmentId
    ? studentInstallments.find((item) => item.id === message.installmentId)
    : undefined;

  let montantXof: number;
  let dateString: string;

  if (message.ruleKey === "receipt") {
    const paymentId = receiptPaymentId(message);
    const payment = paymentId
      ? validPayments.find((item) => item.id === paymentId)
      : undefined;
    if (!payment) return null;
    montantXof = payment.amountXof;
    dateString = payment.paidAt;
  } else {
    const remaining = remainingByInstallment(
      studentInstallments,
      sumXof(validPayments.map((payment) => payment.amountXof)),
    );
    const dueAmount = installment ? remaining[installment.id] ?? installment.amountXof : 0;
    montantXof = message.ruleKey === "late" ? balance.balanceXof : dueAmount;
    dateString = installment?.dueDate ?? today;
  }

  return {
    parent: guardian.fullName,
    eleve: `${student.firstName} ${student.lastName}`,
    classe: className,
    ecole: snapshot.school.name,
    echeance: formatFrenchDate(installment?.dueDate ?? today),
    date: formatFrenchDate(dateString),
    montant: formatAmountValue(Math.max(0, montantXof)),
    solde: formatAmountValue(Math.max(0, balance.balanceXof)),
    lien: message.ruleKey === "receipt" ? receiptUrlFromText(message.messageText) : "",
  };
}

/**
 * Construit le modèle Meta (nom, langue, paramètres du corps) d'un message
 * sortant à partir du modèle approuvé de l'école. Renvoie null si aucun
 * modèle approuvé n'existe : l'adaptateur bascule alors sur un texte libre.
 */
export function buildMetaTemplate(
  snapshot: V2Snapshot,
  message: OutboxMessage,
  now: Date,
  fallbackLanguage = "fr",
): MessageTemplateDraft | null {
  const template = snapshot.templates.find(
    (item) => item.ruleKey === message.ruleKey && item.approvalStatus === "approved",
  );
  if (!template) return null;

  const values = resolveVariables(snapshot, message, now);
  if (!values) return null;

  const order =
    template.variables.length > 0
      ? template.variables
      : META_DEFAULT_VARIABLES[message.ruleKey];
  if (order.length === 0) return null;

  return {
    name: template.providerTemplateName,
    language: template.language || fallbackLanguage,
    bodyParameters: order.map((key) => values[key] ?? ""),
  };
}
