import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { formatFrenchDateTime, formatXof } from "@/lib/ui";
import { isDemoMode } from "@/lib/repository";
import { WhatsAppLinkProvider } from "@/lib/messaging/WhatsAppLinkProvider";
import { getV2Repository } from "@/lib/v2/repository";
import { getSchoolData } from "@/lib/server/queries";

export const dynamic = "force-dynamic";

const statusLabels: Record<string, string> = {
  scheduled: "Planifié",
  sending: "En cours",
  sent: "Envoyé",
  delivered: "Livré",
  read: "Lu",
  failed: "Échoué",
  cancelled: "Annulé",
};

const errorLabels: Record<string, string> = {
  temporary: "Panne temporaire du prestataire.",
  invalid_number: "Numéro invalide ou aucun compte WhatsApp.",
  no_whatsapp: "Aucun compte WhatsApp pour ce numéro.",
  provider_error: "Prestataire WhatsApp non configuré.",
  consent_missing: "Consentement WhatsApp absent ou retiré.",
  quiet_hours: "Heures calmes actives.",
  cap_reached: "Plafond d'envoi atteint.",
  template_not_approved: "Modèle de message non approuvé.",
  school_disabled: "Envoi automatique désactivé pour l'école.",
  global_disabled: "Envoi automatique désactivé sur la plateforme.",
  sending_disabled: "Envoi réel désactivé.",
  duplicate: "Message déjà planifié.",
};

const filters = ["tous", "scheduled", "sent", "delivered", "read", "failed", "cancelled"];

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ statut?: string }>;
}) {
  const { snapshot } = await getSchoolData();
  const params = await searchParams;
  const currentFilter = filters.includes(params.statut ?? "") ? params.statut! : "tous";
  const v2 = await getV2Repository().getV2Snapshot(snapshot.school.id);
  const provider = new WhatsAppLinkProvider(!isDemoMode());
  const messages = v2.outbox
    .filter((item) => currentFilter === "tous" || item.status === currentFilter)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <PageHeader title="Messages" subtitle="Suivi des envois et des livraisons" />
      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((filter) => (
          <Link
            key={filter}
            href={`/messages?statut=${filter}`}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              filter === currentFilter ? "bg-brand-600 text-white" : "bg-white text-slate-600"
            }`}
          >
            {filter === "tous" ? "Tous" : statusLabels[filter] ?? filter}
          </Link>
        ))}
      </div>

      {messages.length === 0 && (
        <p className="rounded-lg bg-white p-4 text-sm text-slate-600">Aucun message pour ce filtre.</p>
      )}

      <div className="space-y-3">
        {messages.map((message) => {
          const student = snapshot.students.find((item) => item.id === message.studentId);
          const link = provider.open({ phoneE164: message.phoneE164, message: message.messageText });
          const definitive = ["invalid_number", "no_whatsapp", "consent_missing", "provider_error"].includes(
            message.lastErrorCode ?? "",
          );
          return (
            <article key={message.id} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">
                    {student ? `${student.firstName} ${student.lastName}` : "Élève"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {statusLabels[message.status] ?? message.status} ·{" "}
                    {formatFrenchDateTime(message.scheduledFor, "Africa/Porto-Novo")} ·{" "}
                    {formatXof(message.costEstimateXof)}
                  </p>
                </div>
                <span className="text-xs text-slate-400">Tentative {message.attempts}/3</span>
              </div>
              {message.lastErrorCode && (
                <p className="mt-2 text-xs text-amber-700">
                  {errorLabels[message.lastErrorCode] ?? "Erreur lors de l'envoi."}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-3 text-xs">
                <Link className="text-brand-700 underline" href={`/eleves/${message.studentId}`}>
                  Corriger le numéro
                </Link>
                {link.ok && link.url && (
                  <a className="text-brand-700 underline" href={link.url} target="_blank" rel="noreferrer">
                    Ouvrir le lien WhatsApp
                  </a>
                )}
                {!definitive && message.status === "failed" && (
                  <span className="text-slate-500">Nouvelle tentative automatique prévue.</span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
