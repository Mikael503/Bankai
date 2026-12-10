"use client";

import { useState, useTransition } from "react";
import { getPaymentReceiptLink } from "@/lib/server/actions";

/** Ouvre le reçu public d'un paiement, en le créant au premier clic si besoin. */
export function ReceiptLinkButton({ paymentId }: { paymentId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className="btn-secondary text-xs"
        disabled={pending}
        onClick={() => {
          setError(null);
          // Onglet ouvert immédiatement pour éviter le blocage des popups,
          // puis rempli quand le lien du reçu est connu.
          const tab = window.open("", "_blank", "noopener,noreferrer");
          startTransition(async () => {
            const result = await getPaymentReceiptLink(paymentId);
            if (result.ok && result.url) {
              if (tab) tab.location.href = result.url;
              else window.location.assign(result.url);
              return;
            }
            tab?.close();
            setError(result.error ?? "Reçu indisponible.");
          });
        }}
      >
        {pending ? "Ouverture…" : "Reçu"}
      </button>
      {error ? <span className="text-xs text-late-fg">{error}</span> : null}
    </span>
  );
}
