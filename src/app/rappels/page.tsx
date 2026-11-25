import { PageHeader } from "@/components/PageHeader";
import { ReminderList } from "@/components/ReminderList";
import { dateInTimeZone } from "@/lib/domain/dates";
import { getReminderCandidates } from "@/lib/domain/reminders";
import { isDemoMode } from "@/lib/repository";
import { getSchoolData } from "@/lib/server/queries";

export default async function RemindersPage() {
  const { snapshot } = await getSchoolData();
  const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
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
      <p className="mt-4 text-xs text-slate-500">
        L&apos;envoi automatique n&apos;est pas inclus dans cette version : le lien ouvre WhatsApp et la confirmation reste manuelle.
      </p>
    </>
  );
}
