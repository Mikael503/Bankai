import { NextResponse } from "next/server";
import { z } from "zod";
import { readV2Config } from "@/lib/v2/config";
import { createWhatsAppGateway } from "@/lib/v2/gateways/whatsapp";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import { detectOptOut } from "@/lib/v2/consent";
import { verifyWebhookSignature } from "@/lib/v2/webhook";

export const dynamic = "force-dynamic";

const payloadSchema = z.object({
  provider_event_id: z.string().min(1),
  guardian_id: z.string().uuid(),
  body: z.string().min(1).max(2000),
});

const CONFIRMATION_TEXT = "Votre désabonnement est confirmé. Vous ne recevrez plus de rappels automatiques.";

export async function POST(request: Request) {
  const config = readV2Config();
  const rawBody = await request.text();
  if (
    !verifyWebhookSignature(
      rawBody,
      request.headers.get("x-webhook-signature"),
      config.whatsappWebhookSecret,
      Date.now(),
    )
  ) {
    return NextResponse.json({ ok: false, error: "Signature invalide." }, { status: 401 });
  }
  if (
    !(await consumeRateLimit(
      getV2Repository(),
      requestIp(request.headers),
      "/api/webhooks/inbound",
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

  const repository = getV2Repository();
  let schoolId: string | null = null;
  let guardianId: string | null = null;
  let phoneE164: string | null = null;
  let alreadyReceived = false;

  for (const id of await repository.listSchoolIds()) {
    const snapshot = await repository.getV2Snapshot(id);
    if (snapshot.inboundMessages.some(
      (item) => item.providerEventId === parsed.data.provider_event_id,
    )) {
      alreadyReceived = true;
      break;
    }
    const guardian = snapshot.guardians.find((item) => item.id === parsed.data.guardian_id);
    if (guardian) {
      schoolId = id;
      guardianId = guardian.id;
      phoneE164 = guardian.phoneE164;
      break;
    }
  }

  if (alreadyReceived) {
    return NextResponse.json({ ok: true, duplicate: true });
  }
  if (!schoolId || !guardianId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const isOptOut = detectOptOut(parsed.data.body);
  await repository.appendInboundMessage({
    schoolId,
    guardianId,
    providerEventId: parsed.data.provider_event_id,
    body: parsed.data.body,
    isOptOut,
  });

  if (isOptOut) {
    await repository.recordConsent({
      schoolId,
      guardianId,
      action: "withdrawn",
      source: "inbound",
      recordedBy: "system",
    });
    await repository.updateGuardianConsent(guardianId, false, null);

    const snapshot = await repository.getV2Snapshot(schoolId);
    for (const message of snapshot.outbox.filter(
      (item) => item.guardianId === guardianId && item.status === "scheduled",
    )) {
      await repository.updateOutbox(message.id, {
        status: "cancelled",
        lastErrorCode: "consent_missing",
      });
    }

    await repository.appendAudit({
      schoolId,
      userId: "system",
      action: "consent.withdrawn",
      entity: "guardian",
      entityId: guardianId,
      details: { source: "inbound" },
    });

    const allowed =
      config.productionSending
      || (phoneE164 !== null && config.allowedTestNumbers.includes(phoneE164));
    if (allowed && phoneE164) {
      const gateway = createWhatsAppGateway({
        adapter: config.whatsappAdapter,
        enabled: true,
        url: config.whatsappApiUrl,
        token: config.whatsappApiToken,
      });
      await gateway.send({
        idempotencyKey: `optout-${parsed.data.provider_event_id}`,
        phoneE164,
        message: CONFIRMATION_TEXT,
        schoolName: "",
      });
    }
  }

  return NextResponse.json({ ok: true, optOut: isOptOut });
}
