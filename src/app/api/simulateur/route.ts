import { NextResponse } from "next/server";
import { z } from "zod";
import { priceForStudents, readAnnualConfig } from "@/lib/v2/annual-pricing";
import { readV2Config } from "@/lib/v2/config";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";

export const dynamic = "force-dynamic";

const schema = z.object({ students: z.number().int().min(0).max(100_000) });

/** Simulateur public : aucune session, aucune donnée métier enregistrée. */
export async function POST(request: Request) {
  const config = readV2Config();
  if (
    !(await consumeRateLimit(
      getV2Repository(),
      requestIp(request.headers),
      "/api/simulateur",
      config,
    ))
  ) {
    return NextResponse.json({ ok: false, error: "Trop de requêtes." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Nombre d'élèves invalide." },
      { status: 400 },
    );
  }

  const result = priceForStudents({ students: parsed.data.students, ...readAnnualConfig() });
  return NextResponse.json({
    ok: true,
    billedStudents: result.billedStudents,
    amountXof: result.amountXof,
    formattedAmount: `${result.amountXof.toLocaleString("fr-FR")} FCFA`,
  });
}
