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

const today = new Date().toISOString().slice(0, 10);

export function StudentForm({ classes, student, guardians = [] }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [firstName, setFirstName] = useState(student?.firstName ?? "");
  const [lastName, setLastName] = useState(student?.lastName ?? "");
  const [classId, setClassId] = useState(student?.classId ?? classes[0]?.id ?? "");
  const [primaryName, setPrimaryName] = useState(guardians.find((item) => item.isPrimary)?.fullName ?? "");
  const [primaryPhone, setPrimaryPhone] = useState(guardians.find((item) => item.isPrimary)?.phoneRaw ?? "");
  const [primaryConsent, setPrimaryConsent] = useState(guardians.find((item) => item.isPrimary)?.whatsappConsent ?? false);
  const [primaryConsentDate, setPrimaryConsentDate] = useState(guardians.find((item) => item.isPrimary)?.consentDate ?? today);
  const [secondaryName, setSecondaryName] = useState(guardians.find((item) => !item.isPrimary)?.fullName ?? "");
  const [secondaryPhone, setSecondaryPhone] = useState(guardians.find((item) => !item.isPrimary)?.phoneRaw ?? "");
  const [secondaryConsent, setSecondaryConsent] = useState(guardians.find((item) => !item.isPrimary)?.whatsappConsent ?? false);
  const [secondaryConsentDate, setSecondaryConsentDate] = useState(guardians.find((item) => !item.isPrimary)?.consentDate ?? today);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const guardiansInput = [
      {
        fullName: primaryName,
        phoneRaw: primaryPhone,
        whatsappConsent: primaryConsent,
        consentDate: primaryConsent ? primaryConsentDate : null,
        isPrimary: true,
      },
    ];
    if (secondaryName.trim()) {
      guardiansInput.push({
        fullName: secondaryName,
        phoneRaw: secondaryPhone,
        whatsappConsent: secondaryConsent,
        consentDate: secondaryConsent ? secondaryConsentDate : null,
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
    return <p className="card text-sm text-red-700">Créez d&apos;abord une classe dans « Années et classes ».</p>;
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

      <fieldset className="space-y-3 rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-sm font-semibold">Parent principal</legend>
        <div>
          <label className="label" htmlFor="primaryName">Nom du parent</label>
          <input id="primaryName" className="input" value={primaryName} onChange={(event) => setPrimaryName(event.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="primaryPhone">Téléphone (format béninois)</label>
          <input id="primaryPhone" className="input" inputMode="tel" placeholder="01 96 12 34 56" value={primaryPhone} onChange={(event) => setPrimaryPhone(event.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={primaryConsent} onChange={(event) => setPrimaryConsent(event.target.checked)} />
          Consentement WhatsApp du parent
        </label>
        {primaryConsent ? (
          <div>
            <label className="label" htmlFor="primaryConsentDate">Date du consentement</label>
            <input id="primaryConsentDate" type="date" className="input" value={primaryConsentDate} onChange={(event) => setPrimaryConsentDate(event.target.value)} required />
          </div>
        ) : null}
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-sm font-semibold">Second contact (facultatif)</legend>
        <div>
          <label className="label" htmlFor="secondaryName">Nom</label>
          <input id="secondaryName" className="input" value={secondaryName} onChange={(event) => setSecondaryName(event.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="secondaryPhone">Téléphone</label>
          <input id="secondaryPhone" className="input" inputMode="tel" value={secondaryPhone} onChange={(event) => setSecondaryPhone(event.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={secondaryConsent} onChange={(event) => setSecondaryConsent(event.target.checked)} />
          Consentement WhatsApp
        </label>
        {secondaryConsent ? (
          <input type="date" className="input" aria-label="Date du consentement du second contact" value={secondaryConsentDate} onChange={(event) => setSecondaryConsentDate(event.target.value)} required />
        ) : null}
      </fieldset>

      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <button className="btn-primary w-full" disabled={pending} type="submit">
        {pending ? "Enregistrement…" : student ? "Enregistrer les modifications" : "Créer l'élève"}
      </button>
    </form>
  );
}
