import { NextResponse } from "next/server";
import { readV2Config } from "@/lib/v2/config";
import { getV2Repository } from "@/lib/v2/repository";
import { runDailyScheduler } from "@/lib/v2/scheduler";

export const dynamic = "force-dynamic";

/** Cron Vercel quotidien vers 07:00 UTC (8 h à Porto-Novo). */
export async function GET(request: Request) {
  const config = readV2Config();
  const authorization = request.headers.get("authorization");
  if (!config.cronSecret || authorization !== `Bearer ${config.cronSecret}`) {
    return NextResponse.json({ ok: false, error: "Non autorisé." }, { status: 401 });
  }

  const result = await runDailyScheduler(getV2Repository(), config, new Date());
  return NextResponse.json({ ok: true, ...result });
}
