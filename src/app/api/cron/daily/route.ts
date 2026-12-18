import { NextResponse } from "next/server";
import { runAnnualSubscriptionCycle } from "@/lib/v2/annual-lifecycle";
import { readAnnualConfig } from "@/lib/v2/annual-pricing";
import { readV2Config } from "@/lib/v2/config";
import { createWhatsAppGateway } from "@/lib/v2/gateways/whatsapp";
import { getV2Repository } from "@/lib/v2/repository";
import { dispatchDueMessages, runDailyScheduler } from "@/lib/v2/scheduler";
import { runTrialLifecycle } from "@/lib/server/trial-lifecycle";

export const dynamic = "force-dynamic";

/** Cron Vercel quotidien vers 07:00 UTC (8 h à Porto-Novo). */
export async function GET(request: Request) {
  const config = readV2Config();
  const authorization = request.headers.get("authorization");
  if (!config.cronSecret || authorization !== `Bearer ${config.cronSecret}`) {
    return NextResponse.json({ ok: false, error: "Non autorisé." }, { status: 401 });
  }

  const repository = getV2Repository();
  const now = new Date();
  // Le cycle d'essai passe avant la planification : une école en lecture seule
  // ne doit préparer aucune relance.
  const trial = await runTrialLifecycle(repository, now);
  // Le cycle annuel passe avant la planification pour qu'une suspension coupe l'envoi immédiatement.
  const annual = await runAnnualSubscriptionCycle(repository, readAnnualConfig(), now);
  const planned = await runDailyScheduler(repository, config, now);
  const gateway = createWhatsAppGateway({
    adapter: config.whatsappAdapter,
    enabled: config.productionSending || config.allowedTestNumbers.length > 0,
    url: config.whatsappApiUrl,
    token: config.whatsappApiToken,
    phoneNumberId: config.whatsappPhoneNumberId,
  });
  const dispatched = await dispatchDueMessages(repository, gateway, config, now);
  return NextResponse.json({ ok: true, trial, annual, planned, dispatched });
}
