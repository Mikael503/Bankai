"use client";

import { useState, useTransition } from "react";
import { signInAction } from "@/lib/server/actions";

export default function LoginPage() {
  const demo =
    process.env.NEXT_PUBLIC_DEMO_MODE === "1" || !process.env.NEXT_PUBLIC_SUPABASE_URL;
  const [email, setEmail] = useState(demo ? "directeur@demo.local" : "");
  const [password, setPassword] = useState(demo ? "demo1234" : "");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSignupHelp, setShowSignupHelp] = useState(false);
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
            <input
              id="email"
              type="email"
              className="input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <div className="relative">
            <label className="label" htmlFor="password">Mot de passe</label>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              className="input pr-12"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="absolute right-2 top-7 rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-100"
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              aria-pressed={showPassword}
              title={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 4.2A10.8 10.8 0 0112 4c5 0 9.3 3.4 10 8a11.2 11.2 0 01-2.1 4.3M6.6 6.6C4.1 8.1 2.5 10.3 2 12c.7 4.6 5 8 10 8 1.6 0 3.1-.4 4.4-1" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2 12c.7-4.6 5-8 10-8s9.3 3.4 10 8c-.7 4.6-5 8-10 8s-9.3-3.4-10-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
          {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
          <button className="btn-primary w-full" disabled={pending} type="submit">
            {pending ? "Connexion…" : "Se connecter"}
          </button>
          <button
            type="button"
            className="text-sm text-brand-700 underline underline-offset-2 hover:text-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
            aria-expanded={showSignupHelp}
            aria-controls="signup-help"
            onClick={() => setShowSignupHelp((value) => !value)}
          >
            {showSignupHelp ? "Masquer" : "Je n&apos;ai pas de compte ?"}
          </button>
          <p
            id="signup-help"
            hidden={!showSignupHelp}
            className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600"
          >
            Demandez au directeur de votre école ou à l&apos;administrateur de la plateforme de créer votre accès. Les comptes sont créés par l&apos;équipe de votre école.
          </p>
        </form>
        {demo ? (
          <p className="mt-5 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
            Mode démo : identifiants pré-remplis. Aucun compte Supabase n&apos;est nécessaire.
          </p>
        ) : (
          <p className="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Connectez-vous avec le compte créé dans Supabase Auth. Les identifiants de démo ne fonctionnent pas dans cet environnement.
          </p>
        )}
      </div>
    </div>
  );
}
