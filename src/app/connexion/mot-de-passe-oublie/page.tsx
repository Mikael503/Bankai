"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { requestPasswordResetAction } from "@/lib/server/registration";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    startTransition(async () => {
      const result = await requestPasswordResetAction(email);
      if (!result.ok) setError(result.error ?? "Demande impossible.");
      else setNotice(result.notice ?? "Demande envoyée.");
    });
  }

  return (
    <div className="mx-auto mt-6 max-w-md">
      <section className="rounded-3xl bg-brand-600 px-6 py-8 text-on-brand">
        <h1 className="font-display text-3xl font-semibold tracking-[-0.015em]">
          Mot de passe oublié
        </h1>
        <p className="mt-2 text-sm text-on-brand/90">
          Recevez un lien pour choisir un nouveau mot de passe.
        </p>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-card p-6">
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label" htmlFor="reset-email">Adresse e-mail</label>
            <input
              id="reset-email"
              type="email"
              className="input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </div>
          {notice ? (
            <p role="status" className="rounded-xl bg-brand-50 p-3 text-sm text-brand-700">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="rounded-xl bg-late-bg p-3 text-sm text-late-fg">
              {error}
            </p>
          ) : null}
          <button className="btn-primary w-full" type="submit" disabled={pending}>
            {pending ? "Envoi…" : "Envoyer le lien"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-ink-muted">
          <Link className="font-semibold text-brand-600 underline" href="/connexion">
            Retour à la connexion
          </Link>
        </p>
      </section>
    </div>
  );
}
