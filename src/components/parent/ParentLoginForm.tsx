"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { parentSignIn } from "@/lib/server/parent-actions";

export function ParentLoginForm({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = await parentSignIn({ phone, code });
      if (!result.ok) {
        setError(result.error ?? "Connexion impossible.");
        return;
      }
      setCode("");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Espace parent</p>
      <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
        Suivre les paiements de mon enfant
      </h1>
      <p className="mt-2 text-sm text-ink-muted">
        Saisissez le numéro de téléphone donné à l’école et le code remis par l’école. Aucun mot de
        passe n’est nécessaire.
      </p>

      {!enabled ? (
        <p className="mt-3 rounded-xl bg-partial-bg px-3 py-2 text-sm text-partial-fg">
          L’espace parent n’est pas encore activé. Contactez l’école.
        </p>
      ) : null}

      <form className="mt-4 space-y-3" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="parent-phone">
            Numéro de téléphone
          </label>
          <input
            id="parent-phone"
            className="input"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="01 96 12 34 56"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            required
            disabled={!enabled || pending}
          />
        </div>
        <div>
          <label className="label" htmlFor="parent-code">
            Code d’accès
          </label>
          <input
            id="parent-code"
            className="input uppercase tracking-[0.2em]"
            type="text"
            inputMode="text"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="8 caractères"
            maxLength={12}
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            required
            disabled={!enabled || pending}
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-xl bg-late-bg px-3 py-2 text-sm text-late-fg">
            {error}
          </p>
        ) : null}

        <button type="submit" className="btn-primary w-full" disabled={!enabled || pending}>
          {pending ? "Vérification…" : "Voir mes paiements"}
        </button>
      </form>

      <p className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
        Le code est remis par l’école et reste personnel. Il ne donne accès qu’aux soldes, aux
        paiements et aux reçus de vos enfants, en lecture seule.
      </p>
    </section>
  );
}
