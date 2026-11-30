"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { submitV2Action } from "@/lib/server/v2-actions";

export function GlobalSendingToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    setError(null);
    startTransition(async () => {
      const result = await submitV2Action({ type: "setGlobalSending", enabled: !enabled });
      if (!result.ok) setError(result.error ?? "Modification impossible.");
      else router.refresh();
    });
  }

  return (
    <div className="rounded-lg border border-line bg-card p-4">
      <p className="text-sm font-semibold">
        Envoi automatique sur la plateforme : {enabled ? "activé" : "désactivé"}
      </p>
      <p className="mt-1 text-xs text-ink-muted">
        L&apos;interrupteur général est désactivé par défaut. Le désactiver arrête immédiatement les envois de toutes les écoles.
      </p>
      {error && <p className="mt-2 text-sm text-late-fg">{error}</p>}
      <button
        type="button"
        disabled={pending}
        onClick={toggle}
        className="mt-3 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-on-brand disabled:opacity-50"
      >
        {enabled ? "Désactiver tous les envois" : "Activer les envois"}
      </button>
    </div>
  );
}
