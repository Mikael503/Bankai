"use client";

import { useState } from "react";

type Simulation = {
  billedStudents: number;
  amountXof: number;
  formattedAmount: string;
};

export function SimulateurForm() {
  const [students, setStudents] = useState("");
  const [result, setResult] = useState<Simulation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function calculate() {
    setError(null);
    setResult(null);
    const count = Number(students);
    if (!Number.isInteger(count) || count < 0 || count > 100_000) {
      setError("Saisissez un nombre d'élèves valide (0 à 100 000).");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/simulateur", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ students: count }),
      });
      const data = await response.json() as Simulation & { error?: string };
      if (!response.ok || !data.formattedAmount) {
        setError(data.error ?? "Calcul impossible.");
        return;
      }
      setResult(data);
    } catch {
      setError("Le service est momentanément indisponible.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card space-y-4">
      <div>
        <label className="label" htmlFor="simulateur-eleves">
          Nombre d&apos;élèves
        </label>
        <input
          id="simulateur-eleves"
          className="input"
          type="number"
          min={0}
          max={100_000}
          step={1}
          inputMode="numeric"
          placeholder="Ex. 152"
          value={students}
          onChange={(event) => setStudents(event.target.value)}
        />
      </div>
      <button className="btn-primary" type="button" disabled={pending} onClick={calculate}>
        {pending ? "Calcul en cours…" : "Calculer mon prix"}
      </button>
      {error && <p role="alert" className="rounded-xl bg-late-bg p-3 text-sm text-late-fg">{error}</p>}
      {result && (
        <div role="status" className="rounded-2xl bg-brand-50 p-4 text-sm text-ink">
          <p>Élèves facturés : {result.billedStudents}</p>
          <p className="text-lg font-bold text-brand-700">Montant annuel : {result.formattedAmount}</p>
        </div>
      )}
      <p className="text-xs text-ink-muted">
        Aucune donnée n&apos;est enregistrée. Le tarif est indiqué à titre indicatif.
      </p>
    </section>
  );
}
