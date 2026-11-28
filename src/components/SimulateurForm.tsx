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
    <section className="card space-y-3">
      <label className="block text-sm font-semibold" htmlFor="simulateur-eleves">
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
      <button className="btn-primary" type="button" disabled={pending} onClick={calculate}>
        {pending ? "Calcul en cours…" : "Calculer mon prix"}
      </button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {result && (
        <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          <p>Élèves facturés : {result.billedStudents}</p>
          <p className="font-bold">Montant annuel : {result.formattedAmount}</p>
        </div>
      )}
      <p className="text-xs text-slate-500">
        Aucune donnée n&apos;est enregistrée. Le tarif est indiqué à titre indicatif.
      </p>
    </section>
  );
}
