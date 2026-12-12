"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitDomainAction } from "@/lib/server/actions";
import { formatXof } from "@/lib/ui";
import type { AcademicYear, FeeItem, SchoolClass } from "@/lib/types";

interface Props {
  years: AcademicYear[];
  classes: SchoolClass[];
  fees: FeeItem[];
  canEdit: boolean;
}

export function SetupForm({ years, classes, fees, canEdit }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [yearLabel, setYearLabel] = useState("");
  const [yearStart, setYearStart] = useState("2026-09-01");
  const [yearEnd, setYearEnd] = useState("2027-07-31");
  const [currentYearId, setCurrentYearId] = useState(years.find((year) => year.isCurrent)?.id ?? "");
  const [className, setClassName] = useState("");
  const [classYearId, setClassYearId] = useState(years.find((year) => year.isCurrent)?.id ?? years[0]?.id ?? "");
  const [feeClassId, setFeeClassId] = useState(classes[0]?.id ?? "");
  const [feeLabel, setFeeLabel] = useState("Scolarité");
  const [feeAmount, setFeeAmount] = useState("");
  const [genClassId, setGenClassId] = useState(classes[0]?.id ?? "");
  const [genCount, setGenCount] = useState("3");
  const [genFirstDate, setGenFirstDate] = useState("2026-10-01");
  const [genInterval, setGenInterval] = useState("30");
  const [genLabel, setGenLabel] = useState("Tranche");

  // Les listes arrivent après le premier rendu (année créée puis classe créée) :
  // on retombe sur le premier élément disponible au lieu de conserver un choix
  // vide qui laisse les boutons désactivés.
  const effectiveClassYearId =
    classYearId || years.find((year) => year.isCurrent)?.id || years[0]?.id || "";
  const effectiveFeeClassId = feeClassId || classes[0]?.id || "";
  const effectiveGenClassId = genClassId || classes[0]?.id || "";

  function run(action: unknown, message: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await submitDomainAction(action);
      if (!result.ok) {
        setError(result.error ?? "Erreur.");
        return;
      }
      setNotice(message);
      router.refresh();
    });
  }

  if (!canEdit) {
    return <p className="card text-sm text-partial-fg">La configuration des années, classes et barèmes est réservée au directeur.</p>;
  }

  return (
    <div className="space-y-4">
      {error ? <p role="alert" className="rounded-lg bg-late-bg p-3 text-sm text-late-fg">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg bg-brand-50 p-3 text-sm text-brand-700">{notice}</p> : null}

      <section className="card space-y-3">
        <h2 className="font-bold">1. Année scolaire</h2>
        <input className="input" placeholder="Ex. 2026-2027" value={yearLabel} onChange={(event) => setYearLabel(event.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <input className="input" type="date" aria-label="Début d'année" value={yearStart} onChange={(event) => setYearStart(event.target.value)} />
          <input className="input" type="date" aria-label="Fin d'année" value={yearEnd} onChange={(event) => setYearEnd(event.target.value)} />
        </div>
        <button
          className="btn-secondary w-full"
          disabled={pending || yearLabel.trim().length < 4}
          onClick={() => run(
            { type: "createAcademicYear", input: { label: yearLabel, startDate: yearStart, endDate: yearEnd, isCurrent: years.length === 0 } },
            "Année scolaire créée.",
          )}
          type="button"
        >
          Créer l&apos;année
        </button>
        {years.length > 0 ? (
          <div>
            <label className="label" htmlFor="current-year">Année courante</label>
            <select id="current-year" className="input" value={currentYearId} onChange={(event) => setCurrentYearId(event.target.value)}>
              {years.map((year) => <option key={year.id} value={year.id}>{year.label}</option>)}
            </select>
            <button className="btn-secondary mt-2 w-full" disabled={pending || !currentYearId} onClick={() => run({ type: "setCurrentAcademicYear", academicYearId: currentYearId }, "Année courante mise à jour.")} type="button">
              Définir comme année courante
            </button>
          </div>
        ) : null}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">2. Classes</h2>
        <input className="input" placeholder="Ex. 6e" value={className} onChange={(event) => setClassName(event.target.value)} />
        {years.length > 0 ? (
          <select className="input" aria-label="Année de la classe" value={effectiveClassYearId} onChange={(event) => setClassYearId(event.target.value)}>
            {years.map((year) => <option key={year.id} value={year.id}>{year.label}</option>)}
          </select>
        ) : null}
        <button
          className="btn-secondary w-full"
          disabled={pending || !className.trim() || !effectiveClassYearId}
          onClick={() => run({ type: "createClass", input: { academicYearId: effectiveClassYearId, name: className } }, "Classe créée.")}
          type="button"
        >
          Créer la classe
        </button>
        {classes.length > 0 ? <p className="text-xs text-ink-muted">Classes : {classes.map((item) => item.name).join(", ")}</p> : null}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">3. Barème par classe</h2>
        <select className="input" aria-label="Classe du barème" value={effectiveFeeClassId} onChange={(event) => setFeeClassId(event.target.value)}>
          {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <input className="input" placeholder="Ex. Scolarité" value={feeLabel} onChange={(event) => setFeeLabel(event.target.value)} />
        <input className="input" type="number" inputMode="numeric" placeholder="Montant FCFA" value={feeAmount} onChange={(event) => setFeeAmount(event.target.value)} />
        <button
          className="btn-secondary w-full"
          disabled={pending || !effectiveFeeClassId || !feeAmount || !feeLabel.trim()}
          onClick={() => run(
            { type: "setFeeItem", input: { classId: effectiveFeeClassId, label: feeLabel, amountXof: Number(feeAmount) } },
            "Barème enregistré.",
          )}
          type="button"
        >
          Enregistrer le barème
        </button>
        {fees.length > 0 ? (
          <ul className="divide-y divide-line text-xs">
            {fees.map((fee) => (
              <li key={fee.id} className="flex justify-between py-1">
                <span>{classes.find((item) => item.id === fee.classId)?.name} · {fee.label}</span>
                <strong>{formatXof(fee.amountXof)}</strong>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">4. Générer les échéances</h2>
        <select className="input" aria-label="Classe pour les échéances" value={effectiveGenClassId} onChange={(event) => setGenClassId(event.target.value)}>
          {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <div className="grid grid-cols-3 gap-2">
          <input className="input" type="number" min={1} max={10} aria-label="Nombre de tranches" value={genCount} onChange={(event) => setGenCount(event.target.value)} />
          <input className="input" type="date" aria-label="Première échéance" value={genFirstDate} onChange={(event) => setGenFirstDate(event.target.value)} />
          <input className="input" type="number" min={1} aria-label="Intervalle en jours" value={genInterval} onChange={(event) => setGenInterval(event.target.value)} />
        </div>
        <input className="input" placeholder="Libellé des tranches" value={genLabel} onChange={(event) => setGenLabel(event.target.value)} />
        <button
          className="btn-primary w-full"
          disabled={pending || !effectiveGenClassId}
          onClick={() => run(
            {
              type: "generateInstallments",
              input: {
                classId: effectiveGenClassId,
                count: Number(genCount),
                firstDueDate: genFirstDate,
                intervalDays: Number(genInterval),
                label: genLabel,
              },
            },
            "Échéances générées pour tous les élèves de la classe.",
          )}
          type="button"
        >
          Générer les échéances
        </button>
      </section>
    </div>
  );
}
