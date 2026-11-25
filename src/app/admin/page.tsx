import { PageHeader } from "@/components/PageHeader";
import { AdminForm } from "@/components/AdminForm";
import { getAdminData } from "@/lib/server/queries";

export default async function AdminPage() {
  const { snapshot } = await getAdminData();
  return (
    <>
      <PageHeader title="Administration de la plateforme" subtitle="Écoles, directeurs et abonnements" backHref="/" />
      <AdminForm schools={snapshot.schools} />
    </>
  );
}
