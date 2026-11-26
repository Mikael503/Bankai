import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { AdminForm } from "@/components/AdminForm";
import { getAdminData } from "@/lib/server/queries";
import { readV2Config } from "@/lib/v2/config";
import { getV2Repository } from "@/lib/v2/repository";

export default async function AdminPage() {
  const { snapshot } = await getAdminData();
  const config = readV2Config();
  const firstSchoolId = (await getV2Repository().listSchoolIds())[0];
  const graceDays = firstSchoolId
    ? (await getV2Repository().getV2Snapshot(firstSchoolId)).platformSettings.graceDays ?? config.graceDays
    : config.graceDays;
  return (
    <>
      <PageHeader title="Administration de la plateforme" subtitle="Écoles, directeurs et abonnements" backHref="/" />
      <AdminForm schools={snapshot.schools} graceDays={graceDays} />
      <Link className="btn-secondary mt-4 inline-block" href="/admin/couts">
        Coûts et plafonds des envois
      </Link>
    </>
  );
}
