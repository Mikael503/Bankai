import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { StudentForm } from "@/components/StudentForm";
import { getSchoolData } from "@/lib/server/queries";

export default async function EditStudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { snapshot } = await getSchoolData();
  const student = snapshot.students.find((item) => item.id === id);
  if (!student) notFound();
  const guardians = snapshot.guardians
    .filter((item) => item.studentId === id)
    .map((item) => ({
      fullName: item.fullName,
      phoneRaw: item.phoneRaw,
      whatsappConsent: item.whatsappConsent,
      consentDate: item.consentDate,
      isPrimary: item.isPrimary,
    }));

  return (
    <>
      <PageHeader title="Modifier l'élève" backHref={`/eleves/${id}`} />
      <StudentForm classes={snapshot.classes} student={student} guardians={guardians} />
    </>
  );
}
