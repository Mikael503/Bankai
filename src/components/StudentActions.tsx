"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitDomainAction } from "@/lib/server/actions";
import type { Payment } from "@/lib/types";
import { formatXof } from "@/lib/ui";

interface Props {
  studentId?: string;
  payments?: Payment[];
  archived?: boolean;
}

export function StudentActions({ studentId, payments = [], archived = false }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [paymentId, setPaymentId] = useState("");

  function run(action: unknown, success?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await submitDomainAction(action);
      if (!result.ok) {
        setError(result.error ?? "Erreur.");
        return;
      }
      success?.();
      router.refresh();
    });
  }

  if (payments.length > 0) {
    return (
      <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
        <div>
          <label className="label" htmlFor="reverse-payment">Annuler un paiement (sans suppression)</label>
          <select id="reverse-payment" className="input" value={paymentId} onChange={(event) => setPaymentId(event.target.value)}>
            <option value="">Choisir un paiement…</option>
            {payments.map((payment) => (
              <option key={payment.id} value={payment.id}>{formatXof(payment.amountXof)} · {payment.paidAt}</option>
            ))}
          </select>
          <input className="input mt-2" placeholder="Motif de l'annulation" value={reason} onChange={(event) => setReason(event.target.value)} />
          <button
            className="btn-danger mt-2 w-full"
            disabled={pending || !paymentId || reason.trim().length < 3}
            onClick={() => {
              const id = paymentId;
              const motif = reason;
              run({ type: "reversePayment", paymentId: id, reason: motif }, () => { setPaymentId(""); setReason(""); });
            }}
            type="button"
          >
            Annuler le paiement
          </button>
        </div>
        {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      </div>
    );
  }

  if (!studentId) return null;

  return (
    <section className="card mt-4">
      <h2 className="font-bold">Ajustement individuel</h2>
      <p className="mt-1 text-xs text-slate-600">Montant négatif = remise. Le motif est obligatoire.</p>
      <div className="mt-3 space-y-2">
        <input className="input" type="number" inputMode="numeric" placeholder="Montant (ex. -5000)" value={amount} onChange={(event) => setAmount(event.target.value)} />
        <input className="input" placeholder="Motif de l'ajustement" value={reason} onChange={(event) => setReason(event.target.value)} />
        <button
          className="btn-secondary w-full"
          disabled={pending || !amount || reason.trim().length < 3}
          onClick={() => {
            const numeric = Number(amount);
            const motif = reason;
            run(
              { type: "createAdjustment", input: { studentId: studentId!, amountXof: numeric, reason: motif } },
              () => { setAmount(""); setReason(""); },
            );
          }}
          type="button"
        >
          Enregistrer l&apos;ajustement
        </button>
        {archived ? (
          <button className="btn-secondary w-full" disabled={pending} onClick={() => run({ type: "archiveStudent", studentId: studentId! })} type="button">
            Déjà archivé
          </button>
        ) : (
          <button className="btn-danger w-full" disabled={pending} onClick={() => run({ type: "archiveStudent", studentId: studentId! })} type="button">
            Archiver l&apos;élève
          </button>
        )}
        {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      </div>
    </section>
  );
}
