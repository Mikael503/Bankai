import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { buildStudentRows } from "@/lib/domain/report";
import { sumXof } from "@/lib/domain/money";
import { getSchoolData } from "@/lib/server/queries";
import { formatXof, statusClass } from "@/lib/ui";

export default async function LatePage() {
  const { snapshot } = await getSchoolData();
  const rows = buildStudentRows(snapshot)
    .filter((row) => row.student.status === "active" && row.balance.overdueXof > 0)
    .sort((a, b) => b.balance.overdueXof - a.balance.overdueXof);
  const total = sumXof(rows.map((row) => row.balance.overdueXof));

  return (
    <>
      <PageHeader
        title="Retards"
        subtitle={`${rows.length} élève${rows.length > 1 ? "s" : ""} · ${formatXof(total)} en retard`}
        action={<a className="btn-secondary text-xs" href="/api/retards.csv">Exporter CSV</a>}
      />

      {rows.length === 0 ? <p className="card text-sm text-ink-muted">Aucun retard à afficher.</p> : null}

      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.student.id}>
            <Link href={`/eleves/${row.student.id}`} className="card block">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{row.studentName}</p>
                  <p className="text-xs text-ink-muted">{row.className} · {row.guardianName}</p>
                </div>
                <span className={`badge ${statusClass(row.balance.status)}`}>{row.balance.status}</span>
              </div>
              <div className="mt-2 flex justify-between text-sm text-late-fg">
                <span>Montant en retard</span>
                <strong>{formatXof(row.balance.overdueXof)}</strong>
              </div>
              <div className="flex justify-between text-xs text-ink-muted">
                <span>Solde total</span>
                <span>{formatXof(row.balance.balanceXof)}</span>
              </div>
              {!row.hasConsent ? <p className="mt-1 text-xs text-partial-fg">WhatsApp désactivé (désinscription ou numéro absent)</p> : null}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
