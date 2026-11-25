import { PageHeader } from "@/components/PageHeader";
import { StudentForm } from "@/components/StudentForm";
import { getSchoolData } from "@/lib/server/queries";

export default async function NewStudentPage() {
  const { snapshot } = await getSchoolData();
  return (
    <>
      <PageHeader title="Nouvel élève" subtitle="Saisir l'élève et le contact du parent" backHref="/eleves" />
      <StudentForm classes={snapshot.classes} />
    </>
  );
}
