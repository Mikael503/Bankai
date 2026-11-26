import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { GlobalSendingToggle } from "@/components/v2/GlobalSendingToggle";
import { readV2Config } from "@/lib/v2/config";
import { alertLabel, buildCostRows } from "@/lib/v2/cost-report";
import { getV2Repository } from "@/lib/v2/repository";
import { getAdminData } from "@/lib/server/queries";
import { formatXof } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function AdminCostsPage() {
  await getAdminData();
  const config = readV2Config();
  const repository = getV2Repository();
  const entries = await Promise.all(
    (await repository.listSchoolIds()).map(async (schoolId) => {
      const snapshot = await repository.getV2Snapshot(schoolId);
      return { schoolId, schoolName: snapshot.school.name, snapshot };
    }),
  );
  const rows = buildCostRows(entries, config, new Date());
  const globalEnabled = entries[0]?.snapshot.platformSettings.globalSendingEnabled ?? false;

  return (
    <>
      <PageHeader
        title="Coûts et plafonds"
        subtitle="Suivi mensuel par école · aucune donnée personnelle n'est affichée"
        backHref="/admin"
      />
      <GlobalSendingToggle enabled={globalEnabled} />

      <section className="card mt-4">
        <h2 className="font-bold">Consommation du mois</h2>
        {rows.length === 0 && (
          <p className="mt-2 text-sm text-slate-600">Aucune école enregistrée.</p>
        )}
        {rows.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2">École</th>
                  <th className="py-2">Mois</th>
                  <th className="py-2">Envoyés</th>
                  <th className="py-2">Échoués</th>
                  <th className="py-2">Coût estimé</th>
                  <th className="py-2">Plafond</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={`${row.schoolId}-${row.month}`}>
                    <td className="py-2 font-medium">{row.schoolName}</td>
                    <td className="py-2">{row.month}</td>
                    <td className="py-2">{row.sent}</td>
                    <td className="py-2">{row.failed}</td>
                    <td className="py-2">
                      {config.messageRateXof > 0 ? formatXof(row.estimatedXof) : "Non tarifé"}
                    </td>
                    <td className={`py-2 ${row.alert === "stop" ? "text-red-700" : row.alert === "warning" ? "text-amber-700" : ""}`}>
                      {row.percent} % · {alertLabel(row.alert)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Link className="btn-secondary mt-4 inline-block" href="/api/admin/couts.csv">
          Exporter le CSV
        </Link>
      </section>
    </>
  );
}
