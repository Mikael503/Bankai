import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { nextAttempt } from "@/lib/v2/delivery";
import { readV2Config } from "@/lib/v2/config";
import { findGuardianByPhone, handleInboundEvent } from "@/lib/v2/inbound-handler";
import {
  isMetaWebhookPayload,
  parseMetaInboundMessages,
  parseMetaStatusEvents,
  type MetaDeliveryEventType,
} from "@/lib/v2/meta-webhooks";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import { verifyMetaWebhookSignature, verifyWebhookSignature } from "@/lib/v2/webhook";

export const dynamic = "force-dynamic";

const eventSchema = z.enum(["sent", "delivered", "read", "failed"]);
const payloadSchema = z.object({
  provider_event_id: z.string().min(1),
  provider_message_id: z.string().min(1),
  event: eventSchema.optional(),
  status: eventSchema.optional(),
  error_code: z.string().max(80).optional(),
});

interface DeliveryEvent {
  providerEventId: string;
  providerMessageId: string;
  event: MetaDeliveryEventType;
  errorCode: string | null;
}

/** Vérification initiale du webhook Meta (hub.challenge). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const config = readV2Config();
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge");
  const expected = config.whatsappWebhookVerifyToken;
  const tokenMatches =
    token.length > 0
    && token.length === expected.length
    && timingSafeEqual(Buffer.from(token, "utf8"), Buffer.from(expected, "utf8"));

  if (mode === "subscribe" && tokenMatches && challenge) {
    return new Response(challenge, {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return NextResponse.json({ ok: false, error: "Vérification refusée." }, { status: 403 });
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
      "/api/webhooks/whatsapp",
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
    const statusEvents: DeliveryEvent[] = parseMetaStatusEvents(body).map((item) => ({
      providerEventId: item.providerEventId,
      providerMessageId: item.providerMessageId,
      event: item.event,
      errorCode: item.errorCode ?? null,
    }));
    const inboundEvents = parseMetaInboundMessages(body);
    if (statusEvents.length === 0 && inboundEvents.length === 0) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    for (const event of statusEvents) {
      let found: { schoolId: string; messageId: string; attempts: number } | null = null;
      for (const schoolId of await repository.listSchoolIds()) {
        const snapshot = await repository.getV2Snapshot(schoolId);
        const message = snapshot.outbox.find(
          (item) => item.providerMessageId === event.providerMessageId,
        );
        if (message) {
          found = { schoolId, messageId: message.id, attempts: message.attempts };
          break;
        }
      }
      if (!found) continue;

      const recorded = await repository.appendMessageEvent({
        schoolId: found.schoolId,
        outboxMessageId: found.messageId,
        providerEventId: event.providerEventId,
        eventType: event.event,
        errorCode: event.errorCode,
      });
      if (!recorded) continue;

      if (event.event === "failed") {
        const code = event.errorCode ?? "temporary";
        const next = nextAttempt({ status: "failed", attempts: found.attempts }, code);
        await repository.updateOutbox(found.messageId, {
          status: next.status,
          attempts: next.attempts,
          lastErrorCode: code,
          scheduledFor: next.retryAt ?? new Date().toISOString(),
        });
      } else {
        await repository.updateOutbox(found.messageId, { status: event.event });
      }
    }

    let inboundProcessed = 0;
    for (const event of inboundEvents) {
      const match = await findGuardianByPhone(repository, event.phoneDigits);
      if (!match) continue;
      const result = await handleInboundEvent(repository, config, {
        providerEventId: event.providerEventId,
        schoolId: match.schoolId,
        guardianId: match.guardianId,
        body: event.body,
        phoneE164: match.phoneE164,
      });
      if (!result.duplicate) inboundProcessed += 1;
    }

    return NextResponse.json({
      ok: true,
      statuses: statusEvents.length,
      inbound: inboundProcessed,
    });
  }

  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Événement invalide." }, { status: 400 });
  }
  const eventType = parsed.data.event ?? parsed.data.status;
  if (!eventType) {
    return NextResponse.json({ ok: false, error: "Type d'événement manquant." }, { status: 400 });
  }

  const event: DeliveryEvent = {
    providerEventId: parsed.data.provider_event_id,
    providerMessageId: parsed.data.provider_message_id,
    event: eventType,
    errorCode: parsed.data.error_code ?? null,
  };

  let found: { schoolId: string; messageId: string; attempts: number } | null = null;
  for (const schoolId of await repository.listSchoolIds()) {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const message = snapshot.outbox.find(
      (item) => item.providerMessageId === event.providerMessageId,
    );
    if (message) {
      found = { schoolId, messageId: message.id, attempts: message.attempts };
      break;
    }
  }
  if (!found) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const recorded = await repository.appendMessageEvent({
    schoolId: found.schoolId,
    outboxMessageId: found.messageId,
    providerEventId: event.providerEventId,
    eventType: event.event,
    errorCode: event.errorCode,
  });
  if (!recorded) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  if (event.event === "failed") {
    const code = event.errorCode ?? "temporary";
    const next = nextAttempt({ status: "failed", attempts: found.attempts }, code);
    await repository.updateOutbox(found.messageId, {
      status: next.status,
      attempts: next.attempts,
      lastErrorCode: code,
      scheduledFor: next.retryAt ?? new Date().toISOString(),
    });
  } else {
    await repository.updateOutbox(found.messageId, { status: event.event });
  }

  return NextResponse.json({ ok: true, duplicate: false });
}
