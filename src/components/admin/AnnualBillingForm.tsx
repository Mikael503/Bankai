"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitV2Action } from "@/lib/server/v2-actions";
import type { AnnualBillingSettings } from "@/lib/v2/types";

const fields: Array<{
  key: keyof AnnualBillingSettings;
  label: string;
  min: number;
  max?: number;
}> = [
  { key: "pricePerStudentAnnualXof", label: "Prix par élève / an (FCFA)", min: 1 },
  { key: "studentBracketSize", label: "Taille d'une tranche (élèves)", min: 1 },
  { key: "minimumBracketStudents", label: "Plancher facturé (élèves)", min: 0 },
  { key: "bracketChangeThresholdPercent", label: "Seuil d'alerte (%)", min: 1, max: 100 },
  { key: "trialDays", label: "Durée de l'essai (jours)", min: 1 },
  { key: "refundDays", label: "Délai de remboursement (jours)", min: 1 },
  { key: "graceDays", label: "Délai de grâce (jours)", min: 1 },
  { key: "renewalNoticeDays", label: "Préavis de renouvellement (jours)", min: 1 },
];

export function AnnualBillingForm({ settings }: { settings: AnnualBillingSettings }) {
  const router = useRouter();
  const [form, setForm] = useState(settings);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await submitV2Action({
        type: "setAnnualBillingSettings",
        input: form,
      });
      if (!result.ok) setError(result.error ?? "Erreur.");
      else {
        setNotice(result.notice ?? "Paramètres enregistrés.");
        router.refresh();
      }
    });
  }

  return (
    <section className="card space-y-4">
      <h2 className="font-bold">Paramètres de la tarification annuelle</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((field) => (
          <label key={field.key} className="flex flex-col text-xs text-slate-600">
            {field.label}
            <input
              className="input mt-1"
              type="number"
              min={field.min}
              max={field.max}
              step={1}
              value={form[field.key]}
              onChange={(event) =>
                setForm({ ...form, [field.key]: Number(event.target.value) })
              }
            />
          </label>
        ))}
      </div>
      <button className="btn-primary" type="button" disabled={pending} onClick={save}>
        Enregistrer la tarification
      </button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    </section>
  );
}
