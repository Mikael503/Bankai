import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { StudentList } from "@/components/StudentList";
import { buildStudentRows } from "@/lib/domain/report";
import { getSchoolData } from "@/lib/server/queries";

export default async function StudentsPage() {
  const { snapshot } = await getSchoolData();
  const rows = buildStudentRows(snapshot).filter((row) => row.student.status === "active");

  return (
    <>
      <PageHeader
        title="Élèves"
        subtitle="Rechercher, filtrer et ouvrir une fiche élève"
        action={<Link className="btn-primary text-xs" href="/eleves/nouveau">+ Élève</Link>}
      />
      <StudentList rows={rows} />
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Link className="btn-secondary" href="/import">Importer un CSV</Link>
        <Link className="btn-secondary" href="/annees-classes">Classes et barème</Link>
      </div>
    </>
  );
}
