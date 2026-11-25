import { toCsv } from "@/lib/domain/csv";
import { buildStudentRows } from "@/lib/domain/report";
import { getRepository } from "@/lib/repository";

export async function GET() {
  const session = await getRepository().getSession();
  if (!session?.schoolId) return new Response("Non autorisé", { status: 401 });

  const snapshot = await getRepository().getSnapshot(session.schoolId);
  const rows = buildStudentRows(snapshot)
    .filter((row) => row.student.status === "active" && row.balance.overdueXof > 0)
    .sort((a, b) => b.balance.overdueXof - a.balance.overdueXof);

  const csv = toCsv(
    ["élève", "classe", "parent", "solde FCFA", "retard FCFA", "consentement WhatsApp"],
    rows.map((row) => [
      row.studentName,
      row.className,
      row.guardianName,
      row.balance.balanceXof,
      row.balance.overdueXof,
      row.hasConsent ? "oui" : "consentement manquant",
    ]),
  );

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="retards.csv"',
    },
  });
}
