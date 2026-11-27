import { NextResponse } from "next/server";
import { z } from "zod";
import { nextAttempt } from "@/lib/v2/delivery";
import { readV2Config } from "@/lib/v2/config";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import { verifyWebhookSignature } from "@/lib/v2/webhook";

export const dynamic = "force-dynamic";

const eventSchema = z.enum(["sent", "delivered", "read", "failed"]);
const payloadSchema = z.object({
  provider_event_id: z.string().min(1),
  provider_message_id: z.string().min(1),
  event: eventSchema.optional(),
  status: eventSchema.optional(),
  error_code: z.string().max(80).optional(),
});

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
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Événement invalide." }, { status: 400 });
  }

  const eventType = parsed.data.event ?? parsed.data.status;
  if (!eventType) {
    return NextResponse.json({ ok: false, error: "Type d'événement manquant." }, { status: 400 });
  }

  const repository = getV2Repository();
  let found: { schoolId: string; messageId: string; attempts: number } | null = null;
  for (const schoolId of await repository.listSchoolIds()) {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const message = snapshot.outbox.find(
      (item) => item.providerMessageId === parsed.data.provider_message_id,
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
    providerEventId: parsed.data.provider_event_id,
    eventType,
    errorCode: parsed.data.error_code ?? null,
  });
  if (!recorded) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  if (eventType === "failed") {
    const next = nextAttempt(
      { status: "failed", attempts: found.attempts },
      parsed.data.error_code ?? "temporary",
    );
    await repository.updateOutbox(found.messageId, {
      status: next.status,
      attempts: next.attempts,
      lastErrorCode: parsed.data.error_code ?? "temporary",
      scheduledFor: next.retryAt ?? new Date().toISOString(),
    });
  } else {
    await repository.updateOutbox(found.messageId, { status: eventType });
  }

  return NextResponse.json({ ok: true, duplicate: false });
}
