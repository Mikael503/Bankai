"use client";

import { useState, useTransition } from "react";
import { signInAction } from "@/lib/server/actions";

export default function LoginPage() {
  const demo =
    process.env.NEXT_PUBLIC_DEMO_MODE === "1" || !process.env.NEXT_PUBLIC_SUPABASE_URL;
  const [email, setEmail] = useState(demo ? "directeur@demo.local" : "");
  const [password, setPassword] = useState(demo ? "demo1234" : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await signInAction(email, password);
      if (result && !result.ok) setError(result.error ?? "Connexion impossible.");
    });
  }

  return (
    <div className="mx-auto mt-10 max-w-md">
      <div className="card">
        <h1 className="text-2xl font-bold">Connexion</h1>
        <p className="mt-2 text-sm text-slate-600">Espace réservé au directeur et au secrétariat.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="email">Adresse e-mail</label>
            <input id="email" type="email" className="input" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="password">Mot de passe</label>
            <input id="password" type="password" className="input" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
          {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
          <button className="btn-primary w-full" disabled={pending} type="submit">
            {pending ? "Connexion…" : "Se connecter"}
          </button>
        </form>
        {demo ? (
          <p className="mt-5 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
            Mode démo : identifiants pré-remplis. Aucun compte Supabase n&apos;est nécessaire.
          </p>
        ) : (
          <p className="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Connectez-vous avec le compte créé dans Supabase Auth.
          </p>
        )}
      </div>
    </div>
  );
}
