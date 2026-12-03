"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitV2Action } from "@/lib/server/v2-actions";
import type { PricePlan } from "@/lib/v2/types";

export function PricePlanForm({ plan }: { plan: PricePlan }) {
  const router = useRouter();
  const [form, setForm] = useState({
    licenceXof: plan.licenceXof,
    maintenanceXof: plan.maintenanceXof,
    maintenancePeriodMonths: plan.maintenancePeriodMonths,
  });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await submitV2Action({ type: "setPricePlan", input: form });
      if (!result.ok) setError(result.error ?? "Erreur.");
      else {
        setNotice(result.notice ?? "Plan tarifaire enregistré.");
        router.refresh();
      }
    });
  }

  return (
    <section className="card space-y-4">
      <div>
        <h2 className="font-bold">Plan tarifaire courant</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Version {plan.version} en vigueur depuis le {plan.effectiveFrom}. Toute
          modification crée une nouvelle version : les factures déjà émises restent
          figées.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col text-xs text-ink-muted">
          Licence unique (FCFA)
          <input
            className="input mt-1"
            type="number"
            min={1}
            step={1}
            value={form.licenceXof}
            onChange={(event) => setForm({ ...form, licenceXof: Number(event.target.value) })}
          />
        </label>
        <label className="flex flex-col text-xs text-ink-muted">
          Maintenance (FCFA)
          <input
            className="input mt-1"
            type="number"
            min={0}
            step={1}
            value={form.maintenanceXof}
            onChange={(event) => setForm({ ...form, maintenanceXof: Number(event.target.value) })}
          />
        </label>
        <label className="flex flex-col text-xs text-ink-muted">
          Période de maintenance (mois)
          <input
            className="input mt-1"
            type="number"
            min={1}
            max={60}
            step={1}
            value={form.maintenancePeriodMonths}
            onChange={(event) =>
              setForm({ ...form, maintenancePeriodMonths: Number(event.target.value) })
            }
          />
        </label>
      </div>
      <button className="btn-primary" type="button" disabled={pending} onClick={save}>
        Créer une nouvelle version
      </button>
      {error && <p role="alert" className="text-sm text-late-fg">{error}</p>}
      {notice && <p role="status" className="text-sm text-brand-700">{notice}</p>}
    </section>
  );
}
