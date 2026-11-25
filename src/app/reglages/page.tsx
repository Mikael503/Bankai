import { PageHeader } from "@/components/PageHeader";
import { SettingsForm } from "@/components/SettingsForm";
import { getSchoolData } from "@/lib/server/queries";

export default async function SettingsPage() {
  const { session, snapshot } = await getSchoolData();
  return (
    <>
      <PageHeader title="Réglages" subtitle="Modèles de messages, rappels et utilisateurs" backHref="/" />
      <SettingsForm
        settings={snapshot.school.settings}
        profiles={snapshot.profiles}
        canEdit={session.role === "director" || session.role === "platform_admin"}
      />
    </>
  );
}
