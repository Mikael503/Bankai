"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitDomainAction } from "@/lib/server/actions";
import { WhatsAppLinkProvider } from "@/lib/messaging/WhatsAppLinkProvider";
import type { ReminderCandidate } from "@/lib/domain/reminders";
import { formatFrenchDate, formatXof, reminderLabel } from "@/lib/ui";

interface PendingReminder {
  id: string;
  studentName: string;
  messageText: string;
  createdAt: string;
}

export function ReminderList({
  candidates,
  pendingReminders,
  demo,
}: {
  candidates: ReminderCandidate[];
  pendingReminders: PendingReminder[];
  demo: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const provider = new WhatsAppLinkProvider(!demo);

  function open(candidate: ReminderCandidate) {
    if (!candidate.messageText) return;
    setError(null);
    const result = provider.open({ phoneE164: candidate.guardianPhoneE164, message: candidate.messageText });
    if (!result.ok || !result.url) {
      setError(result.reason ?? "Ouverture impossible.");
      return;
    }
    window.open(result.url, "_blank", "noopener,noreferrer");
    startTransition(async () => {
      const stored = await submitDomainAction({
        type: "createReminder",
        input: {
          studentId: candidate.studentId,
          installmentId: candidate.installmentId,
          ruleKey: candidate.ruleKey,
          messageText: candidate.messageText!,
        },
      });
      if (!stored.ok) setError(stored.error ?? "Impossible d'enregistrer le rappel.");
      else router.refresh();
    });
  }

  function confirm(reminderId: string) {
    setError(null);
    startTransition(async () => {
      const result = await submitDomainAction({ type: "confirmReminderSent", reminderId });
      if (!result.ok) setError(result.error ?? "Confirmation impossible.");
      else router.refresh();
    });
  }

  const ready = candidates.filter((item) => item.messageText);
  const blocked = candidates.filter((item) => !item.messageText);

  return (
    <>
      {error ? <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {ready.length === 0 && blocked.length === 0 && pendingReminders.length === 0 ? (
        <p className="card text-sm text-slate-600">Aucun rappel à préparer aujourd&apos;hui.</p>
      ) : null}

      <ul className="space-y-3">
        {ready.map((candidate, index) => (
          <li key={`${candidate.installmentId}-${candidate.ruleKey}-${index}`} className="card">
            <div className="flex justify-between gap-2">
              <div>
                <p className="font-semibold">{candidate.studentName} · {candidate.className}</p>
                <p className="text-xs text-slate-500">{candidate.guardianName} · {reminderLabel(candidate.ruleKey)} · échéance {formatFrenchDate(candidate.dueDate)}</p>
              </div>
              <strong className="text-sm">{formatXof(candidate.amountXof)}</strong>
            </div>
            <p className="mt-3 rounded-lg bg-brand-50 p-3 text-sm">{candidate.messageText}</p>
            <button className="btn-primary mt-3 w-full" disabled={pending} onClick={() => open(candidate)} type="button">
              Ouvrir WhatsApp
            </button>
          </li>
        ))}
      </ul>

      {pendingReminders.length > 0 ? (
        <section className="card mt-5">
          <h2 className="font-bold">À confirmer</h2>
          <ul className="mt-2 space-y-3 text-sm">
            {pendingReminders.map((reminder) => (
              <li key={reminder.id} className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold">{reminder.studentName}</p>
                <p className="mt-1 text-xs text-slate-600">{reminder.messageText}</p>
                <button className="btn-secondary mt-2 w-full" disabled={pending} onClick={() => confirm(reminder.id)} type="button">
                  Confirmer « Envoyé »
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {blocked.length > 0 ? (
        <section className="card mt-5">
          <h2 className="font-bold">Rappels bloqués</h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {blocked.map((candidate, index) => (
              <li key={`${candidate.studentId}-${index}`} className="flex justify-between py-2">
                <span>{candidate.studentName}</span>
                <span className="text-amber-800">{candidate.blockedReason ?? "indisponible"}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
