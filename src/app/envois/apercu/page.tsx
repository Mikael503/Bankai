import { PageHeader } from "@/components/PageHeader";
import { OutboxPreview, type OutboxRow } from "@/components/v2/OutboxPreview";
import { readV2Config } from "@/lib/v2/config";
import { getV2Repository } from "@/lib/v2/repository";
import { buildPreview } from "@/lib/v2/scheduler";
import { getSchoolData } from "@/lib/server/queries";
import { formatXof } from "@/lib/domain/money";

export const dynamic = "force-dynamic";

export default async function PreviewPage() {
  const { snapshot } = await getSchoolData();
  const config = readV2Config();
  const repository = getV2Repository();
  const v2 = await repository.getV2Snapshot(snapshot.school.id);
  const preview = buildPreview(v2, new Date(), config);

  const rows: OutboxRow[] = v2.outbox.map((message) => ({
    id: message.id,
    label: snapshot.students.find((item) => item.id === message.studentId)
      ? `${snapshot.students.find((item) => item.id === message.studentId)!.firstName} ${snapshot.students.find((item) => item.id === message.studentId)!.lastName}`
      : "Élève",
    ruleLabel: message.ruleKey,
    scheduledFor: new Date(message.scheduledFor).toLocaleString("fr-FR", {
      timeZone: "Africa/Porto-Novo",
    }),
    status: message.status,
  }));

  return (
    <>
      <PageHeader
        title="Aperçu des envois de demain"
        subtitle="Calcul sans écriture : aucun message n'est envoyé depuis cet écran."
      />
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-700">Candidats identifiés</h2>
        {preview.length === 0 && (
          <p className="rounded-lg bg-white p-4 text-sm text-slate-600">
            Aucun rappel à préparer pour le moment.
          </p>
        )}
        {preview.map((item) => (
          <div key={item.idempotencyKey} className="rounded-lg border border-slate-200 bg-white p-3">
            <p className="font-medium">
              {item.candidate.studentName} · {formatXof(item.candidate.amountXof)}
            </p>
            <p className="text-xs text-slate-500">
              {item.candidate.className} · échéance du {item.candidate.dueDate}
            </p>
            <p className={`mt-1 text-xs ${item.decision.ok ? "text-emerald-700" : "text-amber-700"}`}>
              {item.decision.ok ? "Prêt pour l'envoi automatique" : item.decision.reason}
            </p>
          </div>
        ))}
      </section>
      <section className="mt-6 space-y-3">
        <h2 className="text-sm font-semibold text-slate-700">File d&apos;envoi</h2>
        <OutboxPreview rows={rows} />
        <p className="text-xs text-slate-500">
          Le cron quotidien passe vers 8 h à Porto-Novo. Une heure personnalisée différente sera traitée au prochain passage quotidien.
        </p>
      </section>
    </>
  );
}
