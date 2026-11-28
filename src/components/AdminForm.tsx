"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { submitGlobalAction } from "@/lib/server/actions";
import { submitV2Action } from "@/lib/server/v2-actions";
import type { School, SubscriptionStatus } from "@/lib/types";

export function AdminForm({
  schools,
  graceDays,
}: {
  schools: School[];
  graceDays: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [days, setDays] = useState(graceDays);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    city: "",
    directorName: "",
    directorEmail: "",
    subscriptionStatus: "trial" as SubscriptionStatus,
    trialEndsAt: "2027-01-31",
  });

  function run(action: unknown, message: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await submitGlobalAction(action);
      if (!result.ok) setError(result.error ?? "Erreur.");
      else {
        setNotice(message);
        router.refresh();
      }
    });
  }

  function runV2(action: unknown, message: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await submitV2Action(action);
      if (!result.ok) setError(result.error ?? "Erreur.");
      else {
        setNotice(message);
        router.refresh();
      }
    });
  }

  function saveGraceDays() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await submitV2Action({ type: "setGraceDays", days });
      if (!result.ok) setError(result.error ?? "Erreur.");
      else {
        setNotice("Délai de grâce enregistré.");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}

      <section className="card space-y-3">
        <h2 className="font-bold">Écoles</h2>
        {schools.length === 0 ? <p className="text-sm text-slate-600">Aucune école.</p> : null}
        {schools.map((school) => (
          <SchoolRow key={school.id} school={school} pending={pending} run={run} runV2={runV2} />
        ))}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">Délai de grâce des abonnements</h2>
        <p className="text-sm text-slate-600">
          Nombre de jours pendant lesquels l&apos;école peut encore écrire après une échéance non réglée.
        </p>
        <input
          className="input"
          type="number"
          min={0}
          max={365}
          aria-label="Délai de grâce en jours"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
        />
        <button className="btn-secondary" type="button" disabled={pending} onClick={saveGraceDays}>
          Enregistrer le délai de grâce
        </button>
        <Link className="btn-secondary inline-block" href="/admin/abonnements">
          Tarification annuelle V2.1
        </Link>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">Créer une école et inviter son directeur</h2>
        <input className="input" placeholder="Nom de l'école" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <input className="input" placeholder="Téléphone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          <input className="input" placeholder="Ville" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
        </div>
        <input className="input" placeholder="Nom du directeur" value={form.directorName} onChange={(event) => setForm({ ...form, directorName: event.target.value })} />
        <input className="input" type="email" placeholder="E-mail du directeur" value={form.directorEmail} onChange={(event) => setForm({ ...form, directorEmail: event.target.value })} />
        <select className="input" value={form.subscriptionStatus} onChange={(event) => setForm({ ...form, subscriptionStatus: event.target.value as SubscriptionStatus })}>
          <option value="trial">Essai</option>
          <option value="active">Actif</option>
          <option value="past_due">En retard</option>
          <option value="suspended">Suspendu</option>
        </select>
        <input className="input" type="date" aria-label="Fin de l'essai" value={form.trialEndsAt} onChange={(event) => setForm({ ...form, trialEndsAt: event.target.value })} />
        <button
          className="btn-primary w-full"
          disabled={pending || !form.name.trim() || !form.directorEmail.trim()}
          onClick={() => run({ type: "createSchool", input: form }, "École créée.")}
          type="button"
        >
          Créer l&apos;école
        </button>
      </section>
    </div>
  );
}

function SchoolRow({
  school,
  pending,
  run,
  runV2,
}: {
  school: School;
  pending: boolean;
  run: (action: unknown, message: string) => void;
  runV2: (action: unknown, message: string) => void;
}) {
  const [status, setStatus] = useState<SubscriptionStatus>(school.subscriptionStatus);
  const [trialEndsAt, setTrialEndsAt] = useState(school.trialEndsAt ?? "");

  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="font-semibold">{school.name}</p>
      <p className="text-xs text-slate-500">{school.city} · {school.subscriptionStatus}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <select className="input" value={status} onChange={(event) => setStatus(event.target.value as SubscriptionStatus)}>
          <option value="trial">Essai</option>
          <option value="active">Actif</option>
          <option value="past_due">En retard</option>
          <option value="suspended">Suspendu</option>
        </select>
        <input className="input" type="date" aria-label={`Fin d'essai de ${school.name}`} value={trialEndsAt} onChange={(event) => setTrialEndsAt(event.target.value)} />
      </div>
      <button
        className="btn-secondary mt-2 w-full"
        disabled={pending}
        onClick={() => run(
          { type: "setSchoolSubscription", schoolId: school.id, subscriptionStatus: status, trialEndsAt: trialEndsAt || null },
          "Abonnement mis à jour.",
        )}
        type="button"
      >
        Enregistrer l&apos;abonnement
      </button>
      <button
        className="btn-secondary mt-2 w-full"
        disabled={pending}
        onClick={() => runV2(
          { type: "generateInvoice", schoolId: school.id },
          "Facture annuelle générée.",
        )}
        type="button"
      >
        Générer la facture annuelle
      </button>
    </div>
  );
}
