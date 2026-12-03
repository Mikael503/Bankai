import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { ReminderList } from "@/components/ReminderList";
import { dateInTimeZone } from "@/lib/domain/dates";
import { getReminderCandidates } from "@/lib/domain/reminders";
import { isDemoMode } from "@/lib/repository";
import { getSchoolData } from "@/lib/server/queries";
import { readV2Config } from "@/lib/v2/config";
import { droitsParStatut, effectiveStatus } from "@/lib/v2/status-rights";

export default async function RemindersPage() {
  const { snapshot } = await getSchoolData();
  const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
  const status = effectiveStatus({
    status: snapshot.school.subscriptionStatus,
    trialEndsAt: snapshot.school.trialEndsAt,
    today,
    graceDays: readV2Config().graceDays,
  });
  const rights = droitsParStatut(status);

  if (!rights.peutEnvoyerRelances) {
    return (
      <>
        <PageHeader
          title="Rappels du jour"
          subtitle="Relances WhatsApp"
          backHref="/"
        />
        <section className="card" role="alert">
          <p className="text-sm font-semibold text-ink">
            Les relances WhatsApp sont disponibles après la souscription.
          </p>
          <p className="mt-2 text-sm text-ink-muted">
            {rights.estEnLectureSeule
              ? "Votre essai est terminé. Le compte est en lecture seule : vous pouvez consulter et exporter vos données, mais plus envoyer de relances."
              : "Pendant l'essai gratuit, vous pouvez gérer vos élèves, vos frais et vos paiements. Les relances WhatsApp s'ouvrent avec la licence."}
          </p>
          <Link className="btn-primary mt-4 inline-block" href="/abonnement">
            Voir l&apos;abonnement
          </Link>
        </section>
      </>
    );
  }

  const candidates = getReminderCandidates(snapshot, new Date(), "Africa/Porto-Novo");
  const pendingReminders = snapshot.reminders
    .filter(
      (reminder) =>
        reminder.openedAt !== null &&
        reminder.confirmedSentAt === null &&
        dateInTimeZone(new Date(reminder.createdAt), "Africa/Porto-Novo") === today,
    )
    .map((reminder) => ({
      id: reminder.id,
      studentName:
        snapshot.students.find((student) => student.id === reminder.studentId)
          ? `${snapshot.students.find((student) => student.id === reminder.studentId)!.firstName} ${snapshot.students.find((student) => student.id === reminder.studentId)!.lastName}`
          : "Élève",
      messageText: reminder.messageText,
      createdAt: reminder.createdAt,
    }));

  return (
    <>
      <PageHeader title="Rappels du jour" subtitle={`Messages prêts à envoyer · ${today}`} />
      <ReminderList candidates={candidates} pendingReminders={pendingReminders} demo={isDemoMode()} />
      <p className="mt-4 text-xs text-ink-muted">
        Le lien WhatsApp manuel reste disponible même lorsque l&apos;envoi automatique est coupé. La confirmation reste manuelle ici.
      </p>
    </>
  );
}
