"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitDomainAction } from "@/lib/server/actions";
import type { SchoolClass, Student } from "@/lib/types";

interface Props {
  classes: SchoolClass[];
  student?: Student;
  guardians?: Array<{ fullName: string; phoneRaw: string; whatsappConsent: boolean; consentDate: string | null; isPrimary: boolean }>;
}

export function StudentForm({ classes, student, guardians = [] }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [firstName, setFirstName] = useState(student?.firstName ?? "");
  const [lastName, setLastName] = useState(student?.lastName ?? "");
  const [classId, setClassId] = useState(student?.classId ?? classes[0]?.id ?? "");
  const primaryExisting = guardians.find((item) => item.isPrimary);
  const secondaryExisting = guardians.find((item) => !item.isPrimary);
  const [primaryName, setPrimaryName] = useState(primaryExisting?.fullName ?? "");
  const [primaryPhone, setPrimaryPhone] = useState(primaryExisting?.phoneRaw ?? "");
  const [secondaryName, setSecondaryName] = useState(secondaryExisting?.fullName ?? "");
  const [secondaryPhone, setSecondaryPhone] = useState(secondaryExisting?.phoneRaw ?? "");
  // Les relances ne demandent plus d'accord préalable : un parent est joignable
  // dès qu'un numéro est saisi. On conserve toutefois une désinscription déjà
  // enregistrée (STOP ou déclaration à l'école) lors d'une simple modification.
  const primaryOptedOut = primaryExisting?.whatsappConsent === false;
  const secondaryOptedOut = secondaryExisting?.whatsappConsent === false;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const guardiansInput = [
      {
        fullName: primaryName,
        phoneRaw: primaryPhone,
        whatsappConsent: !primaryOptedOut,
        consentDate: primaryExisting?.consentDate ?? null,
        isPrimary: true,
      },
    ];
    if (secondaryName.trim()) {
      guardiansInput.push({
        fullName: secondaryName,
        phoneRaw: secondaryPhone,
        whatsappConsent: !secondaryOptedOut,
        consentDate: secondaryExisting?.consentDate ?? null,
        isPrimary: false,
      });
    }

    const action = student
      ? { type: "updateStudent" as const, studentId: student.id, input: { firstName, lastName, classId, guardians: guardiansInput } }
      : { type: "createStudent" as const, input: { firstName, lastName, classId, guardians: guardiansInput } };

    startTransition(async () => {
      const result = await submitDomainAction(action);
      if (!result.ok) {
        setError(result.error ?? "Erreur lors de l'enregistrement.");
        return;
      }
      router.push("/eleves");
      router.refresh();
    });
  }

  if (classes.length === 0) {
    return <p className="card text-sm text-late-fg">Créez d&apos;abord une classe dans « Années et classes ».</p>;
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="firstName">Prénom</label>
          <input id="firstName" className="input" value={firstName} onChange={(event) => setFirstName(event.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="lastName">Nom</label>
          <input id="lastName" className="input" value={lastName} onChange={(event) => setLastName(event.target.value)} required />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="classId">Classe</label>
        <select id="classId" className="input" value={classId} onChange={(event) => setClassId(event.target.value)} required>
          {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>

      <fieldset className="space-y-3 rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-semibold">Parent principal</legend>
        <div>
          <label className="label" htmlFor="primaryName">Nom du parent</label>
          <input id="primaryName" className="input" value={primaryName} onChange={(event) => setPrimaryName(event.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="primaryPhone">Téléphone (format béninois)</label>
          <input id="primaryPhone" className="input" inputMode="tel" placeholder="01 96 12 34 56" value={primaryPhone} onChange={(event) => setPrimaryPhone(event.target.value)} />
        </div>
        <p className="text-xs text-ink-muted">
          Si le parent possède un numéro valide, il reçoit automatiquement les relances WhatsApp.
          {primaryOptedOut ? " Ce parent est actuellement désinscrit (STOP ou déclaration à l'école)." : ""}
        </p>
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-semibold">Second contact (facultatif)</legend>
        <div>
          <label className="label" htmlFor="secondaryName">Nom</label>
          <input id="secondaryName" className="input" value={secondaryName} onChange={(event) => setSecondaryName(event.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="secondaryPhone">Téléphone</label>
          <input id="secondaryPhone" className="input" inputMode="tel" value={secondaryPhone} onChange={(event) => setSecondaryPhone(event.target.value)} />
        </div>
        <p className="text-xs text-ink-muted">
          Relances WhatsApp activées par défaut avec un numéro valide.
          {secondaryOptedOut ? " Ce contact est actuellement désinscrit." : ""}
        </p>
      </fieldset>

      {error ? <p role="alert" className="rounded-lg bg-late-bg p-3 text-sm text-late-fg">{error}</p> : null}
      <button className="btn-primary w-full" disabled={pending} type="submit">
        {pending ? "Enregistrement…" : student ? "Enregistrer les modifications" : "Créer l'élève"}
      </button>
    </form>
  );
}
