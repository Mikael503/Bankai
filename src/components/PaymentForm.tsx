"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { getReceiptMessage, submitDomainAction } from "@/lib/server/actions";
import { WhatsAppLinkProvider } from "@/lib/messaging/WhatsAppLinkProvider";
import { formatXof } from "@/lib/ui";

interface StudentOption {
  id: string;
  name: string;
  className: string;
  balanceXof: number;
  status: string;
}

interface Props {
  students: StudentOption[];
  today: string;
  demo: boolean;
  initialStudentId?: string;
}

export function PaymentForm({ students, today, demo, initialStudentId }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [studentId, setStudentId] = useState(initialStudentId ?? "");
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState(today);
  const [method, setMethod] = useState<"cash" | "mobile_money" | "other">("cash");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ message: string; phoneE164: string | null } | null>(null);

  const filtered = useMemo(
    () => students.filter((item) => `${item.name} ${item.className}`.toLowerCase().includes(query.toLowerCase())),
    [students, query],
  );
  const provider = useMemo(() => new WhatsAppLinkProvider(!demo), [demo]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setReceipt(null);

    startTransition(async () => {
      const result = await submitDomainAction({
        type: "recordPayment",
        input: {
          studentId,
          paidAt,
          amountXof: Number(amount),
          method,
          reference: reference.trim() || null,
        },
      });
      if (!result.ok) {
        setError(result.error ?? "Erreur lors de l'enregistrement.");
        return;
      }
      const receiptResult = await getReceiptMessage({ studentId, amountXof: Number(amount), paidAt });
      if (receiptResult.ok && receiptResult.message) {
        setReceipt({ message: receiptResult.message, phoneE164: receiptResult.phoneE164 ?? null });
      }
      setAmount("");
      setReference("");
      router.refresh();
    });
  }

  function openWhatsapp() {
    if (!receipt) return;
    const result = provider.open({ phoneE164: receipt.phoneE164, message: receipt.message });
    if (result.ok && result.url) window.open(result.url, "_blank", "noopener,noreferrer");
    else if (result.reason) setError(result.reason);
  }

  return (
    <>
    <form onSubmit={submit} className="space-y-4">
      <div className="card space-y-3">
        <div>
          <label className="label" htmlFor="student-search">1. Élève</label>
          <input
            id="student-search"
            className="input"
            placeholder="Rechercher par nom ou classe…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className="input mt-2"
            aria-label="Choisir un élève"
            value={studentId}
            onChange={(event) => setStudentId(event.target.value)}
            required
          >
            <option value="">Choisir un élève…</option>
            {filtered.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.className} · solde {formatXof(item.balanceXof)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="amount">2. Montant (FCFA)</label>
            <input id="amount" className="input" type="number" inputMode="numeric" min={1} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="paidAt">Date</label>
            <input id="paidAt" className="input" type="date" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} required />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="method">Mode</label>
            <select id="method" className="input" value={method} onChange={(event) => setMethod(event.target.value as typeof method)}>
              <option value="cash">Espèces</option>
              <option value="mobile_money">Mobile money</option>
              <option value="other">Autre</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="reference">Référence (facultatif)</label>
            <input id="reference" className="input" value={reference} onChange={(event) => setReference(event.target.value)} />
          </div>
        </div>
        {error ? <p role="alert" className="rounded-lg bg-late-bg p-3 text-sm text-late-fg">{error}</p> : null}
        <button className="btn-primary w-full" disabled={pending || !studentId} type="submit">
          {pending ? "Enregistrement…" : "Enregistrer le paiement"}
        </button>
      </div>
    </form>
      {receipt ? (
        <section className="card mt-4" aria-live="polite">
          <h2 className="font-bold">Reçu prêt à envoyer</h2>
          <p className="mt-2 rounded-lg bg-brand-50 p-3 text-sm">{receipt.message}</p>
          <button className="btn-primary mt-3 w-full" onClick={openWhatsapp} type="button">
            Ouvrir WhatsApp
          </button>
        </section>
      ) : null}
    </>
  );
}
