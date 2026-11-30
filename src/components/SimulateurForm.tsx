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
    <section className="pub-card">
      <div>
        <label className="pub-label" htmlFor="simulateur-eleves">
          Nombre d&apos;élèves
        </label>
        <input
          id="simulateur-eleves"
          className="pub-input"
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
      <button className="pub-btn pub-btn-primary mt-4" type="button" disabled={pending} onClick={calculate}>
        {pending ? "Calcul en cours…" : "Calculer mon prix"}
      </button>
      {error && <p role="alert" className="pub-error mt-4">{error}</p>}
      {result && (
        <div role="status" className="pub-result mt-4">
          <p>Élèves facturés : {result.billedStudents}</p>
          <p className="pub-amount">Montant annuel : {result.formattedAmount}</p>
        </div>
      )}
      <p className="pub-muted mt-4">
        Aucune donnée n&apos;est enregistrée. Le tarif est indiqué à titre indicatif.
      </p>
    </section>
  );
}
