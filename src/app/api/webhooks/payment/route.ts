import { NextResponse } from "next/server";
import { z } from "zod";
import { readAnnualConfig } from "@/lib/v2/annual-pricing";
import { readV2Config } from "@/lib/v2/config";
import { confirmLegacyPaidInvoice, confirmPaidInvoice } from "@/lib/v2/payment";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import { verifyWebhookSignature } from "@/lib/v2/webhook";

export const dynamic = "force-dynamic";

const eventSchema = z.enum([
  "payment.succeeded",
  "succeeded",
  "paid",
  "payment.failed",
  "failed",
]);
const payloadSchema = z.object({
  provider_event_id: z.string().min(1),
  gateway_reference: z.string().min(1),
  event: eventSchema.optional(),
  status: eventSchema.optional(),
});

type LocatedInvoice = { schoolId: string; invoiceId: string; annual: boolean };

export async function POST(request: Request) {
  const config = readV2Config();
  const rawBody = await request.text();
  if (
    !verifyWebhookSignature(
      rawBody,
      request.headers.get("x-webhook-signature"),
      config.paymentWebhookSecret,
      Date.now(),
    )
  ) {
    return NextResponse.json({ ok: false, error: "Signature invalide." }, { status: 401 });
  }
  if (
    !(await consumeRateLimit(
      getV2Repository(),
      requestIp(request.headers),
      "/api/webhooks/payment",
      config,
    ))
  ) {
    return NextResponse.json({ ok: false, error: "Trop de requêtes." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "Corps JSON invalide." }, { status: 400 });
  }
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Événement invalide." }, { status: 400 });
  }

  const eventType = parsed.data.event ?? parsed.data.status ?? "payment.succeeded";
  const repository = getV2Repository();
  let found: LocatedInvoice | null = null;
  for (const schoolId of await repository.listSchoolIds()) {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const annual = (snapshot.annualInvoices ?? []).find(
      (item) => item.gatewayReference === parsed.data.gateway_reference,
    );
    if (annual) {
      found = { schoolId, invoiceId: annual.id, annual: true };
      break;
    }
    const legacy = snapshot.invoices.find(
      (item) => item.gatewayReference === parsed.data.gateway_reference,
    );
    if (legacy) {
      found = { schoolId, invoiceId: legacy.id, annual: false };
      break;
    }
  }

  if (!found) return NextResponse.json({ ok: true, ignored: true });

  if (eventType === "payment.failed" || eventType === "failed") {
    const recorded = await repository.appendGatewayEvent({
      schoolId: found.schoolId,
      invoiceId: found.invoiceId,
      providerEventId: parsed.data.provider_event_id,
      eventType,
    });
    return NextResponse.json({ ok: true, failed: true, duplicate: !recorded });
  }

  const snapshot = await repository.getV2Snapshot(found.schoolId);

  if (found.annual) {
    const invoice = (snapshot.annualInvoices ?? []).find((item) => item.id === found!.invoiceId);
    const subscription = await repository.getSubscription(found.schoolId);
    if (!invoice || !subscription) {
      return NextResponse.json({ ok: true, ignored: true });
    }
    const confirmed = await confirmPaidInvoice(
      repository,
      invoice,
      subscription,
      parsed.data.provider_event_id,
      snapshot.annualSettings ?? readAnnualConfig(),
    );
    return NextResponse.json({ ok: true, duplicate: !confirmed });
  }

  const invoice = snapshot.invoices.find((item) => item.id === found!.invoiceId);
  if (!invoice) return NextResponse.json({ ok: true, ignored: true });
  const confirmed = await confirmLegacyPaidInvoice(
    repository,
    invoice,
    {
      subscriptionStatus: snapshot.school.subscriptionStatus ?? "trial",
      trialEndsAt: snapshot.school.trialEndsAt ?? null,
    },
    parsed.data.provider_event_id,
    config,
  );
  return NextResponse.json({ ok: true, duplicate: !confirmed });
}
