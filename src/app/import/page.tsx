import { PageHeader } from "@/components/PageHeader";
import { ImportForm } from "@/components/ImportForm";
import { getSchoolData } from "@/lib/server/queries";

export default async function ImportPage() {
  const { snapshot } = await getSchoolData();
  return (
    <>
      <PageHeader
        title="Importer des élèves"
        subtitle="Colonnes : nom, prenom, classe, nom_parent, telephone_parent"
        backHref="/eleves"
      />
      <ImportForm classes={snapshot.classes.map((item) => ({ id: item.id, name: item.name }))} />
    </>
  );
}
