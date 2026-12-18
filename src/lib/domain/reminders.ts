import { computeBalance } from "./balance";
import { dateInTimeZone, daysBetween } from "./dates";
import { remainingByInstallment } from "./installments";
import { renderMessage } from "./messages";
import { sumXof } from "./money";
import type { Guardian, Reminder, ReminderRuleKey, SchoolSnapshot, Student } from "@/lib/types";

export interface ReminderCandidate {
  studentId: string;
  studentName: string;
  className: string;
  guardianName: string;
  guardianPhoneE164: string | null;
  installmentId: string;
  dueDate: string;
  ruleKey: ReminderRuleKey;
  amountXof: number;
  messageText: string | null;
  blockedReason: "désinscription WhatsApp" | "numéro invalide" | null;
}

function primaryGuardian(guardians: Guardian[], studentId: string): Guardian | undefined {
  return guardians.find((guardian) => guardian.studentId === studentId && guardian.isPrimary)
    ?? guardians.find((guardian) => guardian.studentId === studentId);
}

export function getReminderCandidates(
  snapshot: Pick<
    SchoolSnapshot,
    "school" | "students" | "guardians" | "classes" | "installments" | "adjustments" | "payments" | "reminders"
  >,
  today: Date = new Date(),
  timeZone = "Africa/Porto-Novo",
): ReminderCandidate[] {
  const todayString = dateInTimeZone(today, timeZone);
  const rules = snapshot.school.settings.reminderRules;
  const candidates: ReminderCandidate[] = [];

  for (const student of snapshot.students.filter((item) => item.status === "active")) {
    const studentInstallments = snapshot.installments.filter((item) => item.studentId === student.id);
    if (studentInstallments.length === 0) continue;

    const studentPayments = snapshot.payments.filter(
      (payment) => payment.studentId === student.id && payment.status === "valid",
    );
    const paidTotalXof = sumXof(studentPayments.map((payment) => payment.amountXof));
    const balance = computeBalance(
      {
        installments: studentInstallments,
        adjustments: snapshot.adjustments.filter((item) => item.studentId === student.id),
        payments: studentPayments,
      },
      today,
      timeZone,
    );
    if (balance.balanceXof <= 0) continue;

    const remaining = remainingByInstallment(studentInstallments, paidTotalXof);
    const guardian = primaryGuardian(snapshot.guardians, student.id);
    const className = snapshot.classes.find((item) => item.id === student.classId)?.name ?? "Classe inconnue";
    const blockedReason =
      guardian && !guardian.whatsappConsent
        ? "désinscription WhatsApp"
        : !guardian || !guardian.phoneE164
          ? "numéro invalide"
          : null;

    for (const installment of studentInstallments) {
      const amountXof = remaining[installment.id] ?? 0;
      if (amountXof <= 0) continue;

      const daysUntil = daysBetween(todayString, installment.dueDate);
      const keys: ReminderRuleKey[] = [];
      if (daysUntil === rules.daysBefore) keys.push("before_due");
      if (daysUntil === 0 && rules.dueDay) keys.push("due_day");
      if (daysUntil < 0 && (-daysUntil) % rules.repeatEveryDays === 0) keys.push("late");
      if (keys.length === 0) continue;

      for (const ruleKey of keys) {
        if (ruleKey === "late") {
          const lateCount = snapshot.reminders.filter(
            (reminder) =>
              reminder.installmentId === installment.id &&
              reminder.ruleKey === "late" &&
              dateInTimeZone(new Date(reminder.createdAt), timeZone) <= todayString,
          ).length;
          if (lateCount >= rules.maxLateReminders) continue;
        }

        if (
          snapshot.reminders.some(
            (reminder) =>
              reminder.installmentId === installment.id &&
              reminder.ruleKey === ruleKey &&
              dateInTimeZone(new Date(reminder.createdAt), timeZone) === todayString,
          )
        ) {
          continue;
        }

        const messageText = blockedReason
          ? null
          : renderMessage(snapshot.school.settings.templates[ruleKey], {
              parent: guardian!.fullName,
              eleve: `${student.firstName} ${student.lastName}`,
              classe: className,
              montant: ruleKey === "late" ? balance.balanceXof : amountXof,
              echeance: installment.dueDate,
              ecole: snapshot.school.name,
              date: todayString,
              solde: balance.balanceXof,
            });

        candidates.push({
          studentId: student.id,
          studentName: `${student.firstName} ${student.lastName}`,
          className,
          guardianName: guardian?.fullName ?? "Parent non renseigné",
          guardianPhoneE164: guardian?.phoneE164 ?? null,
          installmentId: installment.id,
          dueDate: installment.dueDate,
          ruleKey,
          amountXof,
          messageText,
          blockedReason,
        });
      }
    }
  }

  return candidates;
}

export function buildReceiptMessage(
  snapshot: Pick<SchoolSnapshot, "school" | "students" | "classes" | "guardians" | "installments" | "adjustments" | "payments">,
  student: Student,
  paidAt: string,
  amountXof: number,
  today: Date = new Date(),
  timeZone = "Africa/Porto-Novo",
  receiptUrl = "",
): string {
  const installments = snapshot.installments.filter((item) => item.studentId === student.id);
  const payments = [
    ...snapshot.payments.filter((payment) => payment.studentId === student.id && payment.status === "valid"),
    { amountXof, status: "valid" },
  ];
  const balance = computeBalance(
    {
      installments,
      adjustments: snapshot.adjustments.filter((item) => item.studentId === student.id),
      payments,
    },
    today,
    timeZone,
  );

  const message = renderMessage(snapshot.school.settings.templates.receipt, {
    parent: primaryGuardian(snapshot.guardians, student.id)?.fullName ?? "Parent",
    eleve: `${student.firstName} ${student.lastName}`,
    classe: snapshot.classes.find((item) => item.id === student.classId)?.name ?? "",
    montant: amountXof,
    echeance: installments[0]?.dueDate ?? dateInTimeZone(today, timeZone),
    ecole: snapshot.school.name,
    date: paidAt,
    solde: balance.balanceXof,
    lien: receiptUrl,
  });

  // Un modèle personnalisé sans {lien} ne doit pas priver le parent du reçu.
  if (receiptUrl && !message.includes(receiptUrl)) {
    return `${message}\nReçu : ${receiptUrl}`;
  }
  return message;
}

export function whatsappUrl(phoneE164: string, message: string): string {
  return `https://wa.me/${phoneE164.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

export function reminderLabel(ruleKey: ReminderRuleKey): string {
  if (ruleKey === "before_due") return "Avant échéance";
  if (ruleKey === "due_day") return "Jour de l'échéance";
  return "Retard";
}

export function hasOpenedReminder(reminders: Reminder[], installmentId: string): boolean {
  return reminders.some((reminder) => reminder.installmentId === installmentId && reminder.openedAt !== null);
}
