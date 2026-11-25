import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";
import { PageHeader } from "@/components/PageHeader";
import { computeDashboard } from "@/lib/domain/report";
import { getSchoolData } from "@/lib/server/queries";
import { formatFrenchDate, formatXof, paymentMethodLabel } from "@/lib/ui";

export default async function DashboardPage() {
  const { session, snapshot } = await getSchoolData();
  const dashboard = computeDashboard(snapshot);

  const cards = [
    { label: "Total attendu", value: formatXof(dashboard.totalExpectedXof) },
    { label: "Total encaissé", value: formatXof(dashboard.totalCollectedXof) },
    { label: "Reste à payer", value: formatXof(dashboard.remainingXof) },
    { label: "Montant en retard", value: formatXof(dashboard.overdueXof) },
  ];

  return (
    <>
      <PageHeader
        title={`Bonjour ${session.fullName}`}
        subtitle={`${snapshot.school.name} · Année ${snapshot.academicYears.find((year) => year.isCurrent)?.label ?? "non définie"}`}
        action={<LogoutButton />}
      />

      <section className="grid grid-cols-2 gap-2" aria-label="Totaux">
        {cards.map((card) => (
          <div key={card.label} className="card">
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className="mt-1 text-sm font-bold">{card.value}</p>
          </div>
        ))}
      </section>

      <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
        {dashboard.overdueStudents} élève{dashboard.overdueStudents > 1 ? "s" : ""} concerné{dashboard.overdueStudents > 1 ? "s" : ""} par un retard.
      </div>

      <nav className="mt-5 grid grid-cols-2 gap-2" aria-label="Accès rapides">
        <Link className="btn-secondary" href="/eleves">Voir les élèves</Link>
        <Link className="btn-secondary" href="/retards">Voir les retards</Link>
        <Link className="btn-secondary" href="/paiements/nouveau">Enregistrer un paiement</Link>
        <Link className="btn-secondary" href="/rappels">Rappels du jour</Link>
        <Link className="btn-secondary" href="/annees-classes">Années et classes</Link>
        <Link className="btn-secondary" href="/import">Importer un CSV</Link>
        <Link className="btn-secondary" href="/reglages">Réglages</Link>
        {session.role === "platform_admin" ? <Link className="btn-secondary" href="/admin">Admin plateforme</Link> : null}
      </nav>

      <section className="card mt-5">
        <h2 className="font-bold">Retards par classe</h2>
        {dashboard.lateByClass.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Aucun retard enregistré.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {dashboard.lateByClass.map((row) => (
              <li key={row.className} className="flex justify-between py-2">
                <span>{row.className} ({row.students})</span>
                <strong>{formatXof(row.overdueXof)}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card mt-4">
        <h2 className="font-bold">Paiements récents</h2>
        {dashboard.recentPayments.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Aucun paiement enregistré.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {dashboard.recentPayments.map((payment) => {
              const student = snapshot.students.find((item) => item.id === payment.studentId);
              return (
                <li key={payment.id} className="flex justify-between py-2">
                  <span>
                    {student ? `${student.firstName} ${student.lastName}` : "Élève"} · {formatFrenchDate(payment.paidAt)}
                    <br />
                    <span className="text-xs text-slate-500">{paymentMethodLabel(payment.method)}</span>
                  </span>
                  <strong>{formatXof(payment.amountXof)}</strong>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
