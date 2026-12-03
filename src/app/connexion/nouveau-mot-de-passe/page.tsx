"use client";

import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";

export default function NewPasswordPage() {
  const [password, setPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const client = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anon) return null;
    return createClient(url, anon);
  }, []);

  useEffect(() => {
    if (!client) return;
    // Supabase place le jeton de récupération dans l'URL ; getSession le consomme.
    client.auth.getSession().then(({ data }) => setReady(Boolean(data.session)));
  }, [client]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!client) {
      setError("Supabase n'est pas configuré dans cet environnement.");
      return;
    }
    if (password.length < 8) {
      setError("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    setPending(true);
    const { error: updateError } = await client.auth.updateUser({ password });
    setPending(false);
    if (updateError) {
      setError("Impossible de changer le mot de passe. Le lien est peut-être expiré.");
      return;
    }
    setNotice("Mot de passe modifié. Vous pouvez maintenant vous connecter.");
    setPassword("");
  }

  return (
    <div className="mx-auto mt-6 max-w-md">
      <section className="rounded-3xl bg-brand-600 px-6 py-8 text-on-brand">
        <h1 className="font-display text-3xl font-semibold tracking-[-0.015em]">
          Nouveau mot de passe
        </h1>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-card p-6">
        {!ready ? (
          <p className="text-sm text-ink-muted">
            Ouvrez cette page depuis le lien reçu par e-mail pour choisir un nouveau mot de passe.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label" htmlFor="new-password">Nouveau mot de passe</label>
              <input
                id="new-password"
                type="password"
                className="input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
              <p className="mt-1 text-xs text-ink-muted">8 caractères minimum.</p>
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
              {pending ? "Enregistrement…" : "Enregistrer le mot de passe"}
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-sm text-ink-muted">
          <Link className="font-semibold text-brand-600 underline" href="/connexion">
            Aller à la connexion
          </Link>
        </p>
      </section>
    </div>
  );
}
