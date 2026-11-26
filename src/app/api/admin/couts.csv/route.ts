import { NextResponse } from "next/server";
import { toCsv } from "@/lib/domain/csv";
import { readV2Config } from "@/lib/v2/config";
import { buildCostRows } from "@/lib/v2/cost-report";
import { getV2Repository } from "@/lib/v2/repository";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getRepository().getSession();
  if (session?.role !== "platform_admin") {
    return NextResponse.json({ ok: false, error: "Accès réservé à l'administration." }, { status: 403 });
  }

  const config = readV2Config();
  const repository = getV2Repository();
  const entries = await Promise.all(
    (await repository.listSchoolIds()).map(async (schoolId) => {
      const snapshot = await repository.getV2Snapshot(schoolId);
      return { schoolId, schoolName: snapshot.school.name, snapshot };
    }),
  );
  const rows = buildCostRows(entries, config, new Date());
  const csv = toCsv(
    ["école", "mois", "envoyés", "échoués", "coût estimé FCFA", "plafond utilisé %"],
    rows.map((row) => [
      row.schoolName,
      row.month,
      row.sent,
      row.failed,
      row.estimatedXof,
      row.percent,
    ]),
  );

  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="couts-v2.csv"',
    },
  });
}
