import { NextResponse } from "next/server";
import { z } from "zod";
import { readV2Config } from "@/lib/v2/config";
import { createWhatsAppGateway } from "@/lib/v2/gateways/whatsapp";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import type { V2Repository } from "@/lib/v2/types";
import { detectOptOut } from "@/lib/v2/consent";
import {
  isMetaWebhookPayload,
  parseMetaInboundMessages,
  phoneMatchesDigits,
} from "@/lib/v2/meta-webhooks";
import { verifyMetaWebhookSignature, verifyWebhookSignature } from "@/lib/v2/webhook";

export const dynamic = "force-dynamic";

const payloadSchema = z.object({
  provider_event_id: z.string().min(1),
  guardian_id: z.string().uuid(),
  body: z.string().min(1).max(2000),
});

const CONFIRMATION_TEXT = "Votre désabonnement est confirmé. Vous ne recevrez plus de rappels automatiques.";

interface InboundInput {
  providerEventId: string;
  schoolId: string;
  guardianId: string;
  body: string;
  phoneE164: string | null;
}

async function handleInbound(
  repository: V2Repository,
  config: ReturnType<typeof readV2Config>,
  input: InboundInput,
): Promise<{ duplicate: boolean; optOut: boolean }> {
  const snapshot = await repository.getV2Snapshot(input.schoolId);
  if (snapshot.inboundMessages.some((item) => item.providerEventId === input.providerEventId)) {
    return { duplicate: true, optOut: false };
  }

  const isOptOut = detectOptOut(input.body);
  await repository.appendInboundMessage({
    schoolId: input.schoolId,
    guardianId: input.guardianId,
    providerEventId: input.providerEventId,
    body: input.body,
    isOptOut,
  });

  if (!isOptOut) {
    return { duplicate: false, optOut: false };
  }

  await repository.recordConsent({
    schoolId: input.schoolId,
    guardianId: input.guardianId,
    action: "withdrawn",
    source: "inbound",
    recordedBy: "system",
  });
  await repository.updateGuardianConsent(input.guardianId, false, null);

  const refreshed = await repository.getV2Snapshot(input.schoolId);
  for (const message of refreshed.outbox.filter(
    (item) => item.guardianId === input.guardianId && item.status === "scheduled",
  )) {
    await repository.updateOutbox(message.id, {
      status: "cancelled",
      lastErrorCode: "consent_missing",
    });
  }

  await repository.appendAudit({
    schoolId: input.schoolId,
    userId: "system",
    action: "consent.withdrawn",
    entity: "guardian",
    entityId: input.guardianId,
    details: { source: "inbound" },
  });

  const allowed =
    config.productionSending
    || (input.phoneE164 !== null && config.allowedTestNumbers.includes(input.phoneE164));
  if (allowed && input.phoneE164) {
    const gateway = createWhatsAppGateway({
      adapter: config.whatsappAdapter,
      enabled: true,
      url: config.whatsappApiUrl,
      token: config.whatsappApiToken,
      phoneNumberId: config.whatsappPhoneNumberId,
    });
    await gateway.send({
      idempotencyKey: `optout-${input.providerEventId}`,
      phoneE164: input.phoneE164,
      message: CONFIRMATION_TEXT,
      schoolName: "",
    });
  }

  return { duplicate: false, optOut: true };
}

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
      let match: { schoolId: string; guardianId: string; phoneE164: string | null } | null = null;
      for (const id of await repository.listSchoolIds()) {
        const snapshot = await repository.getV2Snapshot(id);
        const guardian = snapshot.guardians.find((item) =>
          phoneMatchesDigits(item.phoneE164, event.phoneDigits),
        );
        if (guardian) {
          match = { schoolId: id, guardianId: guardian.id, phoneE164: guardian.phoneE164 };
          break;
        }
      }
      if (!match) continue;
      const result = await handleInbound(repository, config, {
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

  const result = await handleInbound(repository, config, {
    providerEventId: parsed.data.provider_event_id,
    schoolId,
    guardianId,
    body: parsed.data.body,
    phoneE164,
  });
  return NextResponse.json({ ok: true, optOut: result.optOut });
}
