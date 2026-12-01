"use client";

import { useId, useState } from "react";
import { formatAmountValue } from "@/lib/domain/money";
import { priceView } from "@/lib/v2/price-display";

interface PriceCalculatorProps {
  pricePerStudentAnnualXof: number;
  studentBracketSize: number;
  minimumBracketStudents: number;
}

const presets = [100, 150, 200, 300, 500];

export function PriceCalculator(props: PriceCalculatorProps) {
  const [students, setStudents] = useState(200);
  const view = priceView(students, props);
  const labelId = useId();

  return (
    <div className="flex flex-col gap-6 rounded-[28px] bg-brand-600 p-9 text-on-brand">
      <span id={labelId} className="text-[15px] font-semibold">
        Nombre d&apos;élèves de votre école
      </span>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-2.5">
        {presets.map((value) => {
          const pressed = value === students;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={pressed}
              onClick={() => setStudents(value)}
              className={`min-h-11 min-w-16 rounded-xl border px-[18px] text-base font-semibold transition-colors ${
                pressed
                  ? "border-on-brand bg-surface text-ink"
                  : "border-on-brand/45 bg-transparent text-on-brand hover:bg-card/10"
              }`}
            >
              {value}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="flex flex-col gap-2.5 border-t border-on-brand/30 pt-6">
        <span className="text-sm font-medium text-on-brand/90">Prix pour l&apos;année scolaire</span>
        <div className="font-display text-[clamp(2.75rem,6vw,4rem)] font-semibold leading-none tracking-[-0.02em]">
          {formatAmountValue(view.amountXof)}
          <span className="ml-2.5 font-sans text-lg font-semibold tracking-normal">FCFA</span>
        </div>
        <div className="text-[15px] font-medium">Tranche : {view.tranche}</div>
        <div className="text-[15px] text-on-brand/90">
          Environ {formatAmountValue(view.perMonthXof)} FCFA par mois d&apos;école, sur 9 mois
        </div>
      </div>
      <p className="text-[13px] leading-[1.55] text-on-brand/95">
        Tarif indicatif : {props.pricePerStudentAnnualXof} FCFA par élève et par an, avec une première tranche jusqu&apos;à 150 élèves. 30 jours d&apos;essai avant le premier paiement.
      </p>
    </div>
  );
}
