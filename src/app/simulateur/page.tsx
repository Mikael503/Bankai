import { PageHeader } from "@/components/PageHeader";
import { SimulateurForm } from "@/components/SimulateurForm";

export default function SimulateurPage() {
  return (
    <>
      <PageHeader
        title="Calculer mon prix"
        subtitle="Tarif annuel selon l'effectif — aucune donnée n'est enregistrée."
        backHref="/"
      />
      <SimulateurForm />
    </>
  );
}
