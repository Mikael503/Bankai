"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { School } from "@/lib/types";
import { submitV2Action } from "@/lib/server/v2-actions";
import { OVERRIDE_REASON_ERROR, OVERRIDE_REASON_MIN_LENGTH } from "@/lib/v2/annual-validation";
import type { SchoolBillingOverride } from "@/lib/v2/types";

function nullableNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function SchoolOverrideForm({
  school,
  override,
}: {
  school: School;
  override: SchoolBillingOverride | null;
}) {
  const router = useRouter();
  const [price, setPrice] = useState(override?.pricePerStudentAnnualXof?.toString() ?? "");
  const [bracket, setBracket] = useState(override?.studentBracketSize?.toString() ?? "");
  const [minimum, setMinimum] = useState(override?.minimumBracketStudents?.toString() ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    setNotice(null);
    if (reason.trim().length < OVERRIDE_REASON_MIN_LENGTH) {
      setError(OVERRIDE_REASON_ERROR);
      return;
    }
    startTransition(async () => {
      const result = await submitV2Action({
        type: "setSchoolBillingOverride",
        schoolId: school.id,
        pricePerStudentAnnualXof: nullableNumber(price),
        studentBracketSize: nullableNumber(bracket),
        minimumBracketStudents: nullableNumber(minimum),
        reason: reason.trim(),
      });
      if (!result.ok) setError(result.error ?? "Erreur.");
      else {
        setNotice(result.notice ?? "Exception enregistrée.");
        setReason("");
        router.refresh();
      }
    });
  }

  return (
    <details className="rounded-lg border border-slate-200 p-3">
      <summary className="cursor-pointer font-semibold">{school.name}</summary>
      {override && (
        <p className="mt-2 text-xs text-slate-600">
          Exception active : {override.reason}
        </p>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col text-xs text-slate-600">
          Prix par élève / an (FCFA)
          <input className="input mt-1" type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label className="flex flex-col text-xs text-slate-600">
          Taille de tranche
          <input className="input mt-1" type="number" min={1} value={bracket} onChange={(e) => setBracket(e.target.value)} />
        </label>
        <label className="flex flex-col text-xs text-slate-600">
          Plancher facturé
          <input className="input mt-1" type="number" min={0} value={minimum} onChange={(e) => setMinimum(e.target.value)} />
        </label>
        <label className="flex flex-col text-xs text-slate-600">
          Motif (obligatoire)
          <input
            className="input mt-1"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex. accord commercial signé"
            minLength={OVERRIDE_REASON_MIN_LENGTH}
            maxLength={500}
          />
        </label>
      </div>
      <button className="btn-secondary mt-3" type="button" disabled={pending} onClick={save}>
        Enregistrer l&apos;exception
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-2 text-sm text-emerald-800">{notice}</p>}
    </details>
  );
}
