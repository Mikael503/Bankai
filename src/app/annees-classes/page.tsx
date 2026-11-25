import { PageHeader } from "@/components/PageHeader";
import { SetupForm } from "@/components/SetupForm";
import { getSchoolData } from "@/lib/server/queries";

export default async function SetupPage() {
  const { session, snapshot } = await getSchoolData();
  return (
    <>
      <PageHeader title="Années, classes et barème" subtitle="Configurer l'année en cours puis générer les échéances" backHref="/" />
      <SetupForm
        years={snapshot.academicYears}
        classes={snapshot.classes}
        fees={snapshot.feeItems}
        canEdit={session.role === "director" || session.role === "platform_admin"}
      />
    </>
  );
}
