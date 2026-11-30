"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { submitV2Action } from "@/lib/server/v2-actions";

export interface OutboxRow {
  id: string;
  label: string;
  ruleLabel: string;
  scheduledFor: string;
  status: string;
}

const ruleLabels: Record<string, string> = {
  before_due: "Avant échéance",
  due_day: "Jour de l'échéance",
  late: "En retard",
  receipt: "Reçu de paiement",
};

const statusLabels: Record<string, string> = {
  scheduled: "Planifié",
  sending: "En cours",
  sent: "Envoyé",
  delivered: "Livré",
  read: "Lu",
  failed: "Échoué",
  cancelled: "Annulé",
};

export function OutboxPreview({ rows }: { rows: OutboxRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function cancel(id: string | null) {
    setError(null);
    startTransition(async () => {
      const result = await submitV2Action(
        id ? { type: "cancelOutboxMessage", outboxMessageId: id } : { type: "cancelAllOutbox" },
      );
      if (!result.ok) setError(result.error ?? "Annulation impossible.");
      else router.refresh();
    });
  }

  if (rows.length === 0) {
    return <p className="rounded-lg bg-card p-4 text-sm text-ink-muted">Aucun message planifié.</p>;
  }

  return (
    <div className="space-y-3">
      {error && <p className="rounded-lg bg-late-bg p-3 text-sm text-late-fg">{error}</p>}
      {rows.map((row) => (
        <div key={row.id} className="rounded-lg border border-line bg-card p-3">
          <p className="font-medium">{row.label}</p>
          <p className="text-xs text-ink-muted">
            {ruleLabels[row.ruleLabel] ?? row.ruleLabel} · {row.scheduledFor} ·{" "}
            {statusLabels[row.status] ?? row.status}
          </p>
          {row.status === "scheduled" && (
            <button
              type="button"
              disabled={pending}
              onClick={() => cancel(row.id)}
              className="mt-2 rounded border border-line px-3 py-1 text-xs font-medium text-ink disabled:opacity-50"
            >
              Annuler ce message
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        disabled={pending}
        onClick={() => cancel(null)}
        className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-on-brand disabled:opacity-50"
      >
        Tout annuler
      </button>
    </div>
  );
}
