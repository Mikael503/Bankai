import Link from "next/link";
import { SimulateurForm } from "@/components/SimulateurForm";

export default function SimulateurPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <header className="mb-6">
        <Link href="/" className="inline-block text-sm font-medium text-brand-600 hover:text-brand-700">
          ← Retour
        </Link>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-[-0.015em] text-ink">
          Calculer mon prix
        </h1>
        <p className="mt-2 text-ink-muted">
          Tarif annuel selon l&apos;effectif — aucune donnée n&apos;est enregistrée.
        </p>
      </header>
      <SimulateurForm />
    </div>
  );
}
