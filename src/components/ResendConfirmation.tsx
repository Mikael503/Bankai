"use client";

import { useState, useTransition } from "react";
import { resendConfirmationAction } from "@/lib/server/registration";

export function ResendConfirmation({ email }: { email: string }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function resend() {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const result = await resendConfirmationAction(email);
      if (!result.ok) setError(result.error ?? "Renvoi impossible.");
      else setMessage(result.notice ?? "E-mail renvoyé.");
    });
  }

  return (
    <div className="mt-4">
      <button className="btn-secondary w-full" type="button" onClick={resend} disabled={pending}>
        {pending ? "Envoi…" : "Renvoyer l'e-mail"}
      </button>
      <p className="mt-2 text-xs text-ink-muted">
        Un seul envoi par minute, cinq par heure.
      </p>
      {message ? (
        <p role="status" className="mt-3 rounded-xl bg-brand-50 p-3 text-sm text-brand-700">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-late-bg p-3 text-sm text-late-fg">
          {error}
        </p>
      ) : null}
    </div>
  );
}
