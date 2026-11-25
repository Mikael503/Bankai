import { computeBalance, type BalanceResult } from "./balance";
import { sumXof } from "./money";
import type { SchoolSnapshot, Student } from "@/lib/types";

export interface StudentRow {
  student: Student;
  studentName: string;
  className: string;
  guardianName: string;
  hasConsent: boolean;
  balance: BalanceResult;
}

export function buildStudentRows(
  snapshot: Pick<SchoolSnapshot, "students" | "classes" | "guardians" | "installments" | "adjustments" | "payments">,
  today: Date = new Date(),
  timeZone = "Africa/Porto-Novo",
): StudentRow[] {
  return snapshot.students.map((student) => {
    const installments = snapshot.installments.filter((item) => item.studentId === student.id);
    const adjustments = snapshot.adjustments.filter((item) => item.studentId === student.id);
    const payments = snapshot.payments.filter((item) => item.studentId === student.id);
    const guardian = snapshot.guardians.find(
      (item) => item.studentId === student.id && item.isPrimary,
    ) ?? snapshot.guardians.find((item) => item.studentId === student.id);

    return {
      student,
      studentName: `${student.firstName} ${student.lastName}`,
      className: snapshot.classes.find((item) => item.id === student.classId)?.name ?? "—",
      guardianName: guardian?.fullName ?? "—",
      hasConsent: Boolean(guardian?.whatsappConsent && guardian.phoneE164),
      balance: computeBalance({ installments, adjustments, payments }, today, timeZone),
    };
  });
}

export interface DashboardData {
  totalExpectedXof: number;
  totalCollectedXof: number;
  remainingXof: number;
  overdueXof: number;
  overdueStudents: number;
  lateByClass: Array<{ className: string; overdueXof: number; students: number }>;
  recentPayments: SchoolSnapshot["payments"];
}

export function computeDashboard(
  snapshot: SchoolSnapshot,
  today: Date = new Date(),
  timeZone = "Africa/Porto-Novo",
): DashboardData {
  const activeRows = buildStudentRows(snapshot, today, timeZone).filter((row) => row.student.status === "active");
  const totalExpectedXof = sumXof(activeRows.map((row) => row.balance.totalDueXof));
  const totalCollectedXof = sumXof(
    snapshot.payments.filter((payment) => payment.status === "valid").map((payment) => payment.amountXof),
  );
  const remainingXof = sumXof(activeRows.map((row) => Math.max(0, row.balance.balanceXof)));
  const overdueXof = sumXof(activeRows.map((row) => row.balance.overdueXof));
  const overdueStudents = activeRows.filter((row) => row.balance.overdueXof > 0).length;

  const lateByClass = Object.values(
    activeRows.reduce<Record<string, { className: string; overdueXof: number; students: number }>>((acc, row) => {
      if (row.balance.overdueXof <= 0) return acc;
      const current = acc[row.className] ?? { className: row.className, overdueXof: 0, students: 0 };
      current.overdueXof += row.balance.overdueXof;
      current.students += 1;
      acc[row.className] = current;
      return acc;
    }, {}),
  ).sort((a, b) => b.overdueXof - a.overdueXof);

  const recentPayments = [...snapshot.payments]
    .filter((payment) => payment.status === "valid")
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  return { totalExpectedXof, totalCollectedXof, remainingXof, overdueXof, overdueStudents, lateByClass, recentPayments };
}
