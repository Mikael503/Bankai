"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { registerSchoolAction } from "@/lib/server/registration";

export function SignupForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    schoolName: "",
    city: "",
    directorName: "",
    whatsappPhone: "",
    email: "",
    password: "",
    acceptedTerms: false,
    website: "",
  });

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await registerSchoolAction(form);
      if (!result.ok) {
        setError(result.error ?? "Inscription impossible.");
        return;
      }
      router.push(
        `/inscription/verifiez-votre-email?email=${encodeURIComponent(result.email ?? form.email)}`,
      );
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label" htmlFor="schoolName">Nom de l&apos;école</label>
        <input
          id="schoolName"
          className="input"
          value={form.schoolName}
          onChange={(event) => update("schoolName", event.target.value)}
          autoComplete="organization"
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="city">Ville</label>
        <input
          id="city"
          className="input"
          value={form.city}
          onChange={(event) => update("city", event.target.value)}
          autoComplete="address-level2"
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="directorName">Nom et prénom du directeur</label>
        <input
          id="directorName"
          className="input"
          value={form.directorName}
          onChange={(event) => update("directorName", event.target.value)}
          autoComplete="name"
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="whatsappPhone">Numéro WhatsApp du directeur</label>
        <input
          id="whatsappPhone"
          className="input"
          inputMode="tel"
          placeholder="01 96 12 34 56"
          value={form.whatsappPhone}
          onChange={(event) => update("whatsappPhone", event.target.value)}
          autoComplete="tel"
          required
        />
        <p className="mt-1 text-xs text-ink-muted">
          Format béninois. Ce numéro est enregistré mais ne sera pas vérifié.
        </p>
      </div>
      <div>
        <label className="label" htmlFor="signup-email">Adresse e-mail</label>
        <input
          id="signup-email"
          type="email"
          className="input"
          value={form.email}
          onChange={(event) => update("email", event.target.value)}
          autoComplete="email"
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="signup-password">Mot de passe</label>
        <input
          id="signup-password"
          type="password"
          className="input"
          value={form.password}
          onChange={(event) => update("password", event.target.value)}
          autoComplete="new-password"
          minLength={8}
          required
        />
        <p className="mt-1 text-xs text-ink-muted">8 caractères minimum.</p>
      </div>

      {/* Champ piège : invisible pour un humain, rempli par les robots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="website">Site web</label>
        <input
          id="website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(event) => update("website", event.target.value)}
        />
      </div>

      <label className="flex items-start gap-3 rounded-xl border border-line bg-card p-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4"
          checked={form.acceptedTerms}
          onChange={(event) => update("acceptedTerms", event.target.checked)}
          required
        />
        <span>
          J&apos;accepte les{" "}
          <Link className="font-semibold text-brand-700 underline" href="/conditions-generales-de-vente" target="_blank">
            conditions de vente
          </Link>
          , les{" "}
          <Link className="font-semibold text-brand-700 underline" href="/conditions-utilisation" target="_blank">
            conditions d&apos;utilisation
          </Link>{" "}
          et la{" "}
          <Link className="font-semibold text-brand-700 underline" href="/politique-confidentialite" target="_blank">
            politique de confidentialité
          </Link>.
        </span>
      </label>

      {error ? (
        <p role="alert" className="rounded-xl bg-late-bg p-3 text-sm text-late-fg">
          {error}
        </p>
      ) : null}

      <button className="btn-primary w-full" type="submit" disabled={pending}>
        {pending ? "Création du compte…" : "Créer le compte de mon école"}
      </button>

      <p className="text-center text-sm text-ink-muted">
        Déjà un compte ?{" "}
        <Link className="font-semibold text-brand-700 underline" href="/connexion">
          Se connecter
        </Link>
      </p>
    </form>
  );
}
