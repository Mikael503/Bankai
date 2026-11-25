import { PageHeader } from "@/components/PageHeader";
import { PaymentForm } from "@/components/PaymentForm";
import { buildStudentRows } from "@/lib/domain/report";
import { dateInTimeZone } from "@/lib/domain/dates";
import { isDemoMode } from "@/lib/repository";
import { getSchoolData } from "@/lib/server/queries";

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ studentId?: string }>;
}) {
  const { snapshot } = await getSchoolData();
  const { studentId } = await searchParams;
  const rows = buildStudentRows(snapshot).filter((row) => row.student.status === "active");

  return (
    <>
      <PageHeader title="Nouveau paiement" subtitle="Trois interactions : élève, montant, validation" backHref="/eleves" />
      <PaymentForm
        students={rows.map((row) => ({
          id: row.student.id,
          name: row.studentName,
          className: row.className,
          balanceXof: row.balance.balanceXof,
          status: row.balance.status,
        }))}
        today={dateInTimeZone(new Date(), "Africa/Porto-Novo")}
        demo={isDemoMode()}
        initialStudentId={studentId}
      />
    </>
  );
}
