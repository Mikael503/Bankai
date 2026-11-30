"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { submitV2Action } from "@/lib/server/v2-actions";

export interface ConsentRow {
  guardianId: string;
  guardianName: string;
  studentName: string;
  hasConsent: boolean;
  consentDate: string | null;
}

export function ConsentForm({
  rows,
  schoolName,
}: {
  rows: ConsentRow[];
  schoolName: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function change(guardianId: string, action: "granted" | "withdrawn") {
    setError(null);
    startTransition(async () => {
      const result = await submitV2Action({
        type: "recordConsent",
        guardianId,
        action,
        source: "staff",
      });
      if (!result.ok) setError(result.error ?? "Enregistrement impossible.");
      else router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-line bg-card p-4 print:hidden">
        <h2 className="font-semibold">Parents et consentements</h2>
        {error && <p className="mt-2 rounded bg-late-bg p-2 text-sm text-late-fg">{error}</p>}
        {rows.length === 0 && (
          <p className="mt-2 text-sm text-ink-muted">Aucun parent enregistré.</p>
        )}
        <ul className="mt-3 divide-y divide-line text-sm">
          {rows.map((row) => (
            <li key={row.guardianId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="font-medium">{row.guardianName}</p>
                <p className="text-xs text-ink-muted">
                  Parent de {row.studentName} ·{" "}
                  {row.hasConsent
                    ? `Consentement enregistré le ${row.consentDate ?? "—"}`
                    : "Consentement absent ou retiré"}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pending || row.hasConsent}
                  onClick={() => change(row.guardianId, "granted")}
                  className="rounded border border-brand-500 px-3 py-1 text-xs font-medium text-brand-700 disabled:opacity-40"
                >
                  Enregistrer l&apos;accord
                </button>
                <button
                  type="button"
                  disabled={pending || !row.hasConsent}
                  onClick={() => change(row.guardianId, "withdrawn")}
                  className="rounded border border-line px-3 py-1 text-xs font-medium text-ink disabled:opacity-40"
                >
                  Retirer
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-line bg-card p-4 print:border-0">
        <h2 className="font-semibold">Formulaire imprimable</h2>
        <p className="mt-2 text-sm leading-6">
          J&apos;accepte que l&apos;école {schoolName} m&apos;envoie des messages WhatsApp concernant
          uniquement les frais de scolarité de mon enfant. Je peux retirer mon consentement à tout
          moment en répondant STOP.
        </p>
        <p className="mt-6 text-xs text-ink-muted">
          Nom et prénom du parent : ______________________________ · Signature : ______________________ · Date : ____________
        </p>
        <button
          type="button"
          onClick={() => window.print()}
          className="mt-4 rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink print:hidden"
        >
          Imprimer le formulaire
        </button>
      </section>
    </div>
  );
}
