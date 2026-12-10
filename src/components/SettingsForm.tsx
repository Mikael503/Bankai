"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitDomainAction } from "@/lib/server/actions";
import type { Profile, SchoolSettings, TemplateKey } from "@/lib/types";

const TEMPLATE_LABELS: Record<TemplateKey, string> = {
  before_due: "Avant échéance",
  due_day: "Jour de l'échéance",
  late: "Retard",
  receipt: "Reçu de paiement",
};

export function SettingsForm({ settings, profiles, canEdit }: { settings: SchoolSettings; profiles: Profile[]; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rules, setRules] = useState(settings.reminderRules);
  const [templates, setTemplates] = useState(settings.templates);
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState<"director" | "secretary">("secretary");

  function saveSettings() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await submitDomainAction({ type: "updateSchoolSettings", input: { reminderRules: rules, templates } });
      if (!result.ok) setError(result.error ?? "Erreur.");
      else {
        setNotice("Réglages enregistrés.");
        router.refresh();
      }
    });
  }

  function addStaff() {
    setError(null);
    startTransition(async () => {
      const result = await submitDomainAction({ type: "createStaff", input: { fullName: staffName, email: staffEmail, role: staffRole } });
      if (!result.ok) setError(result.error ?? "Erreur.");
      else {
        setStaffName("");
        setStaffEmail("");
        setNotice("Utilisateur ajouté.");
        router.refresh();
      }
    });
  }

  if (!canEdit) {
    return <p className="card text-sm text-partial-fg">Les réglages sont réservés au directeur.</p>;
  }

  return (
    <div className="space-y-4">
      {error ? <p role="alert" className="rounded-lg bg-late-bg p-3 text-sm text-late-fg">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg bg-brand-50 p-3 text-sm text-brand-700">{notice}</p> : null}

      <section className="card space-y-3">
        <h2 className="font-bold">Règles de rappel</h2>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">Jours avant échéance
            <input className="input mt-1" type="number" min={1} max={30} value={rules.daysBefore} onChange={(event) => setRules({ ...rules, daysBefore: Number(event.target.value) })} />
          </label>
          <label className="text-sm">Intervalle après retard (jours)
            <input className="input mt-1" type="number" min={1} max={30} value={rules.repeatEveryDays} onChange={(event) => setRules({ ...rules, repeatEveryDays: Number(event.target.value) })} />
          </label>
          <label className="text-sm">Maximum de rappels de retard
            <input className="input mt-1" type="number" min={1} max={10} value={rules.maxLateReminders} onChange={(event) => setRules({ ...rules, maxLateReminders: Number(event.target.value) })} />
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input type="checkbox" checked={rules.dueDay} onChange={(event) => setRules({ ...rules, dueDay: event.target.checked })} />
            Rappel le jour de l&apos;échéance
          </label>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">Modèles de messages</h2>
        <p className="text-xs text-ink-muted">Variables : {'{parent}'}, {'{eleve}'}, {'{classe}'}, {'{montant}'}, {'{echeance}'}, {'{ecole}'}, {'{date}'}, {'{solde}'}, {'{lien}'} (reçu).</p>
        {(Object.keys(TEMPLATE_LABELS) as TemplateKey[]).map((key) => (
          <div key={key}>
            <label className="label" htmlFor={`template-${key}`}>{TEMPLATE_LABELS[key]}</label>
            <textarea
              id={`template-${key}`}
              className="input min-h-24 py-2"
              value={templates[key]}
              onChange={(event) => setTemplates({ ...templates, [key]: event.target.value })}
            />
          </div>
        ))}
        <button className="btn-primary w-full" disabled={pending} onClick={saveSettings} type="button">Enregistrer les réglages</button>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">Utilisateurs</h2>
        <ul className="divide-y divide-line text-sm">
          {profiles.map((profile) => (
            <li key={profile.id} className="flex justify-between py-2">
              <span>{profile.fullName}<br /><span className="text-xs text-ink-muted">{profile.email}</span></span>
              <span className="text-xs">{profile.role === "director" ? "Directeur" : "Secrétariat"}</span>
            </li>
          ))}
        </ul>
        <div className="grid gap-2 border-t border-line pt-3">
          <input className="input" placeholder="Nom complet" value={staffName} onChange={(event) => setStaffName(event.target.value)} />
          <input className="input" type="email" placeholder="Adresse e-mail" value={staffEmail} onChange={(event) => setStaffEmail(event.target.value)} />
          <select className="input" value={staffRole} onChange={(event) => setStaffRole(event.target.value as typeof staffRole)}>
            <option value="secretary">Secrétariat</option>
            <option value="director">Directeur</option>
          </select>
          <button className="btn-secondary w-full" disabled={pending || !staffName.trim() || !staffEmail.trim()} onClick={addStaff} type="button">
            Ajouter l&apos;utilisateur
          </button>
        </div>
      </section>
    </div>
  );
}
