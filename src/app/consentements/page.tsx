import { PageHeader } from "@/components/PageHeader";
import { ConsentForm, type ConsentRow } from "@/components/v2/ConsentForm";
import { formatFrenchDateTime } from "@/lib/ui";
import { isDemoMode } from "@/lib/repository";
import { getV2Repository } from "@/lib/v2/repository";
import { getSchoolData } from "@/lib/server/queries";

export const dynamic = "force-dynamic";

const sourceLabels: Record<string, string> = {
  form: "Formulaire signé",
  staff: "Saisie par l'école",
  inbound: "Message du parent",
};

export default async function ConsentementsPage() {
  const { snapshot } = await getSchoolData();
  const v2 = await getV2Repository().getV2Snapshot(snapshot.school.id);
  const students = new Map(snapshot.students.map((item) => [item.id, item]));
  const guardians = new Map(snapshot.guardians.map((item) => [item.id, item]));

  const rows: ConsentRow[] = v2.guardians
    .filter((guardian) => guardian.schoolId === snapshot.school.id)
    .map((guardian) => {
      const student = students.get(guardian.studentId);
      return {
        guardianId: guardian.id,
        guardianName: guardian.fullName,
        studentName: student ? `${student.firstName} ${student.lastName}` : "Élève inconnu",
        hasConsent: guardian.whatsappConsent,
        consentDate: guardian.consentDate,
      };
    });

  const history = [...v2.consentEvents].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const profiles = new Map(snapshot.profiles.map((item) => [item.id, item.fullName]));
  const demoMode = isDemoMode();

  return (
    <>
      <PageHeader
        title="Consentements WhatsApp"
        subtitle="Aucun message automatique sans accord enregistré et non retiré."
      />
      <ConsentForm rows={rows} schoolName={snapshot.school.name} />

      <section className="card mt-4">
        <h2 className="font-bold">Historique des consentements</h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Aucun événement enregistré.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {history.map((event) => {
              const guardian = guardians.get(event.guardianId);
              const student = guardian ? students.get(guardian.studentId) : undefined;
              return (
                <li key={event.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    <strong>{guardian?.fullName ?? "Parent"}</strong>
                    {student ? ` · ${student.firstName} ${student.lastName}` : ""}
                    <br />
                    <span className="text-xs text-slate-500">
                      {sourceLabels[event.source] ?? event.source} ·{" "}
                      {event.recordedBy === "system"
                        ? "Système"
                        : profiles.get(event.recordedBy) ?? event.recordedBy}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className={event.action === "granted" ? "text-emerald-700" : "text-red-700"}>
                      {event.action === "granted" ? "Accord enregistré" : "Consentement retiré"}
                    </span>
                    <br />
                    <span className="text-xs text-slate-500">
                      {formatFrenchDateTime(event.createdAt, "Africa/Porto-Novo")}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {demoMode && (
          <p className="mt-3 text-xs text-slate-500">
            Mode démonstration : les modifications restent locales et aucun message n&apos;est envoyé.
          </p>
        )}
      </section>
    </>
  );
}
