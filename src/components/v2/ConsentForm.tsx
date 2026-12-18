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
}: {
  rows: ConsentRow[];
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
    <section className="rounded-lg border border-line bg-card p-4 print:hidden">
      <h2 className="font-semibold">Parents et désinscriptions</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Les relances partent automatiquement vers les numéros enregistrés. Un parent peut demander
        à ne plus recevoir de messages (réponse STOP ou demande à l&apos;école) : une fois
        désinscrit, aucun message ne lui est plus envoyé.
      </p>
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
                  ? "Messages WhatsApp activés"
                  : `Désinscrit${row.consentDate ? ` le ${row.consentDate}` : ""}`}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending || !row.hasConsent}
                onClick={() => change(row.guardianId, "withdrawn")}
                className="rounded border border-line px-3 py-1 text-xs font-medium text-ink disabled:opacity-40"
              >
                Désinscrire
              </button>
              <button
                type="button"
                disabled={pending || row.hasConsent}
                onClick={() => change(row.guardianId, "granted")}
                className="rounded border border-brand-500 px-3 py-1 text-xs font-medium text-brand-700 disabled:opacity-40"
              >
                Réactiver
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
