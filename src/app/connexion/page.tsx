"use client";

import { useState, useTransition } from "react";
import { PublicTheme } from "@/components/PublicTheme";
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
    <PublicTheme maxWidth="560px">
      <section className="pub-hero pub-hero--compact">
        <h1>Connexion</h1>
        <p>Espace réservé au directeur et au secrétariat.</p>
      </section>

      <section className="pub-card">
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="pub-label" htmlFor="email">Adresse e-mail</label>
            <input
              id="email"
              type="email"
              className="pub-input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <div>
            <label className="pub-label" htmlFor="password">Mot de passe</label>
            <div className="pub-input-wrap">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                className="pub-input"
                style={{ paddingRight: 56 }}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="pub-eye"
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
          </div>
          {error ? <p role="alert" className="pub-error">{error}</p> : null}
          <button className="pub-btn pub-btn-primary w-full" disabled={pending} type="submit">
            {pending ? "Connexion…" : "Se connecter"}
          </button>
          <button
            type="button"
            className="pub-link"
            aria-expanded={showSignupHelp}
            aria-controls="signup-help"
            onClick={() => setShowSignupHelp((value) => !value)}
          >
            {showSignupHelp ? "Masquer" : "Je n'ai pas de compte ?"}
          </button>
          <p
            id="signup-help"
            hidden={!showSignupHelp}
            className="pub-note"
          >
            Demandez au directeur de votre école ou à l&apos;administrateur de la plateforme de créer votre accès. Les comptes sont créés par l&apos;équipe de votre école.
          </p>
        </form>
        {demo ? (
          <p className="pub-note mt-5">
            Mode démo : identifiants pré-remplis. Aucun compte Supabase n&apos;est nécessaire.
          </p>
        ) : (
          <p className="pub-note mt-5">
            Connectez-vous avec le compte créé dans Supabase Auth. Les identifiants de démo ne fonctionnent pas dans cet environnement.
          </p>
        )}
      </section>
    </PublicTheme>
  );
}
