import { NextResponse } from "next/server";
import { z } from "zod";
import { readV2Config } from "@/lib/v2/config";
import { findGuardianByPhone, handleInboundEvent } from "@/lib/v2/inbound-handler";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import {
  isMetaWebhookPayload,
  parseMetaInboundMessages,
} from "@/lib/v2/meta-webhooks";
import { verifyMetaWebhookSignature, verifyWebhookSignature } from "@/lib/v2/webhook";

export const dynamic = "force-dynamic";

const payloadSchema = z.object({
  provider_event_id: z.string().min(1),
  guardian_id: z.string().uuid(),
  body: z.string().min(1).max(2000),
});

export async function POST(request: Request) {
  const config = readV2Config();
  const rawBody = await request.text();
  const signatureValid =
    verifyWebhookSignature(
      rawBody,
      request.headers.get("x-webhook-signature"),
      config.whatsappWebhookSecret,
      Date.now(),
    )
    || verifyMetaWebhookSignature(
      rawBody,
      request.headers.get("x-hub-signature-256"),
      config.whatsappWebhookSecret,
    );
  if (!signatureValid) {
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

  const repository = getV2Repository();

  if (isMetaWebhookPayload(body)) {
    const events = parseMetaInboundMessages(body);
    if (events.length === 0) {
      return NextResponse.json({ ok: true, ignored: true });
    }
    let processed = 0;
    for (const event of events) {
      const match = await findGuardianByPhone(repository, event.phoneDigits);
      if (!match) continue;
      const result = await handleInboundEvent(repository, config, {
        providerEventId: event.providerEventId,
        schoolId: match.schoolId,
        guardianId: match.guardianId,
        body: event.body,
        phoneE164: match.phoneE164,
      });
      if (!result.duplicate) processed += 1;
    }
    return NextResponse.json({ ok: true, processed });
  }

  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Événement invalide." }, { status: 400 });
  }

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

  const result = await handleInboundEvent(repository, config, {
    providerEventId: parsed.data.provider_event_id,
    schoolId,
    guardianId,
    body: parsed.data.body,
    phoneE164,
  });
  return NextResponse.json({ ok: true, optOut: result.optOut });
}
