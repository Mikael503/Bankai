"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { parseImportRows } from "@/lib/domain/csv";
import { DEFAULT_PHONE_CONFIG } from "@/lib/domain/phone";
import { submitDomainAction } from "@/lib/server/actions";
import type { ImportRow } from "@/lib/types";

export function ImportForm({ classes }: { classes: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [className, setClassName] = useState(classes[0]?.name ?? "");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function readFile(file: File) {
    setError(null);
    setDone(null);
    try {
      const text = await file.text();
      setRows(parseImportRows(text, DEFAULT_PHONE_CONFIG));
    } catch (parseError) {
      setRows([]);
      setError(parseError instanceof Error ? parseError.message : "Fichier illisible.");
    }
  }

  function validate() {
    startTransition(async () => {
      const result = await submitDomainAction({ type: "importStudents", className, rows });
      if (!result.ok) {
        setError(result.error ?? "Import impossible.");
        return;
      }
      setDone(`${rows.filter((row) => !row.error).length} élève(s) importé(s).`);
      setRows([]);
      router.refresh();
    });
  }

  const validCount = rows.filter((row) => !row.error).length;
  const invalidCount = rows.length - validCount;

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <a className="btn-secondary w-full" href="/api/modele-csv" download>Télécharger le modèle CSV</a>
        <div>
          <label className="label" htmlFor="import-class">Classe d&apos;import</label>
          <select id="import-class" className="input" value={className} onChange={(event) => setClassName(event.target.value)}>
            {classes.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="csv-file">Fichier CSV</label>
          <input
            id="csv-file"
            className="input"
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void readFile(file);
            }}
          />
        </div>
      </div>

      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {done ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{done}</p> : null}

      {rows.length > 0 ? (
        <section className="card">
          <h2 className="font-bold">Aperçu</h2>
          <p className="mt-1 text-xs text-slate-600">{validCount} ligne(s) valide(s) · {invalidCount} erreur(s)</p>
          <div className="mt-3 space-y-2">
            {rows.map((row) => (
              <div key={row.line} className={`rounded-lg p-2 text-xs ${row.error ? "bg-red-50 text-red-800" : "bg-slate-50"}`}>
                <strong>Ligne {row.line}</strong> · {row.firstName} {row.lastName} · {row.className} · {row.guardianName}
                {row.error ? <p>{row.error}</p> : null}
              </div>
            ))}
          </div>
          <button className="btn-primary mt-4 w-full" disabled={pending || validCount === 0} onClick={validate} type="button">
            {pending ? "Importation…" : `Importer ${validCount} élève(s)`}
          </button>
        </section>
      ) : null}
    </div>
  );
}
