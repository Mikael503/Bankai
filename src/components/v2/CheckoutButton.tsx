"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { submitV2Action } from "@/lib/server/v2-actions";

export function CheckoutButton({ label = "Payer maintenant" }: { label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function pay() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await submitV2Action({ type: "startCheckout" });
      if (!result.ok) {
        setError(result.error ?? "Paiement impossible.");
        return;
      }
      if (result.notice) setNotice(result.notice);
      if (result.url) {
        if (/^https?:\/\//i.test(result.url)) {
          window.location.assign(result.url);
        } else {
          router.push(result.url);
        }
      } else {
        router.refresh();
      }
    });
  }

  return (
    <div>
      <button type="button" className="btn-primary" disabled={pending} onClick={pay}>
        {pending ? "Traitement…" : label}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-late-fg">{error}</p>}
      {notice && <p role="status" className="mt-2 text-sm text-brand-700">{notice}</p>}
    </div>
  );
}
