import Link from "next/link";
import { PublicTheme } from "@/components/PublicTheme";
import { SimulateurForm } from "@/components/SimulateurForm";

export default function SimulateurPage() {
  return (
    <PublicTheme>
      <section className="pub-hero">
        <Link className="pub-back" href="/">← Retour</Link>
        <h1>Calculer mon prix</h1>
        <p>Tarif annuel selon l&apos;effectif — aucune donnée n&apos;est enregistrée.</p>
      </section>
      <SimulateurForm />
    </PublicTheme>
  );
}
