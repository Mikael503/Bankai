"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitV2Action } from "@/lib/server/v2-actions";

export function RefundButton({ invoiceId }: { invoiceId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function requestRefund() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await submitV2Action({ type: "requestRefund", invoiceId });
      if (!result.ok) setError(result.error ?? "Erreur.");
      else {
        setNotice(result.notice ?? "Demande enregistrée.");
        router.refresh();
      }
    });
  }

  return (
    <div className="mt-2">
      <button className="btn-secondary" type="button" disabled={pending} onClick={requestRefund}>
        Demander le remboursement
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-2 text-sm text-emerald-800">{notice}</p>}
    </div>
  );
}
