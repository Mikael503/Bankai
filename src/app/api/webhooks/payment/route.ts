import { NextResponse } from "next/server";
import { z } from "zod";
import { readAnnualConfig } from "@/lib/v2/annual-pricing";
import { readV2Config } from "@/lib/v2/config";
import { classifyFedaPayEvent, fedapayEventSchema } from "@/lib/v2/fedapay";
import {
  confirmLegacyPaidInvoice,
  confirmPaidInvoice,
  provisionalSubscription,
} from "@/lib/v2/payment";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import type { V2Repository } from "@/lib/v2/types";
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

async function locateInvoice(
  repository: V2Repository,
  gatewayReference: string,
  hints?: { schoolId?: string; invoiceId?: string },
): Promise<LocatedInvoice | null> {
  const schoolIds = await repository.listSchoolIds();

  if (hints?.schoolId && hints.invoiceId && schoolIds.includes(hints.schoolId)) {
    const snapshot = await repository.getV2Snapshot(hints.schoolId);
    const annual = (snapshot.annualInvoices ?? []).find(
      (item) => item.id === hints.invoiceId && item.schoolId === hints.schoolId,
    );
    if (annual) {
      return { schoolId: hints.schoolId, invoiceId: annual.id, annual: true };
    }
    const legacy = snapshot.invoices.find(
      (item) => item.id === hints.invoiceId && item.schoolId === hints.schoolId,
    );
    if (legacy) {
      return { schoolId: hints.schoolId, invoiceId: legacy.id, annual: false };
    }
  }

  for (const schoolId of schoolIds) {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const annual = (snapshot.annualInvoices ?? []).find(
      (item) => item.gatewayReference === gatewayReference,
    );
    if (annual) {
      return { schoolId, invoiceId: annual.id, annual: true };
    }
    const legacy = snapshot.invoices.find(
      (item) => item.gatewayReference === gatewayReference,
    );
    if (legacy) {
      return { schoolId, invoiceId: legacy.id, annual: false };
    }
  }
  return null;
}

export async function POST(request: Request) {
  const config = readV2Config();
  const fedapay = config.paymentGateway === "fedapay";
  const rawBody = await request.text();
  if (
    !verifyWebhookSignature(
      rawBody,
      request.headers.get(fedapay ? "x-fedapay-signature" : "x-webhook-signature"),
      config.paymentWebhookSecret,
      Date.now(),
      fedapay ? "s" : "v1",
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

  const repository = getV2Repository();

  if (fedapay) {
    const parsed = fedapayEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Événement invalide." }, { status: 400 });
    }
    const outcome = classifyFedaPayEvent(parsed.data);
    if (outcome.kind === "ignored") {
      return NextResponse.json({ ok: true, ignored: true });
    }
    if (outcome.kind === "invalid") {
      return NextResponse.json({ ok: false, error: "Événement invalide." }, { status: 400 });
    }

    const found = await locateInvoice(repository, outcome.gatewayReference, outcome);
    if (!found) return NextResponse.json({ ok: true, ignored: true });

    const snapshot = await repository.getV2Snapshot(found.schoolId);
    if (found.annual) {
      const invoice = (snapshot.annualInvoices ?? []).find(
        (item) => item.id === found.invoiceId,
      );
      if (!invoice) return NextResponse.json({ ok: true, ignored: true });
      if (outcome.amountXof !== undefined && outcome.amountXof !== invoice.amountXof) {
        return NextResponse.json({ ok: true, ignored: true });
      }
      if (outcome.kind === "failed") {
        const recorded = await repository.appendGatewayEvent({
          schoolId: found.schoolId,
          invoiceId: invoice.id,
          providerEventId: outcome.providerEventId,
          eventType: "payment.failed",
        });
        return NextResponse.json({ ok: true, failed: true, duplicate: !recorded });
      }
      const subscription =
        await repository.getSubscription(found.schoolId)
        ?? provisionalSubscription({
          schoolId: found.schoolId,
          academicYearLabel: invoice.academicYearLabel,
          trialEndsAt: snapshot.school.trialEndsAt ?? null,
          billedAmountXof: invoice.amountXof,
        });
      const confirmed = await confirmPaidInvoice(
        repository,
        invoice,
        subscription,
        outcome.providerEventId,
        snapshot.annualSettings ?? readAnnualConfig(),
      );
      return NextResponse.json({ ok: true, duplicate: !confirmed });
    }

    const invoice = snapshot.invoices.find((item) => item.id === found.invoiceId);
    if (!invoice) return NextResponse.json({ ok: true, ignored: true });
    if (outcome.amountXof !== undefined && outcome.amountXof !== invoice.amountXof) {
      return NextResponse.json({ ok: true, ignored: true });
    }
    if (outcome.kind === "failed") {
      const recorded = await repository.appendGatewayEvent({
        schoolId: found.schoolId,
        invoiceId: invoice.id,
        providerEventId: outcome.providerEventId,
        eventType: "payment.failed",
      });
      return NextResponse.json({ ok: true, failed: true, duplicate: !recorded });
    }
    const confirmed = await confirmLegacyPaidInvoice(
      repository,
      invoice,
      {
        subscriptionStatus: snapshot.school.subscriptionStatus ?? "trial",
        trialEndsAt: snapshot.school.trialEndsAt ?? null,
      },
      outcome.providerEventId,
      config,
    );
    return NextResponse.json({ ok: true, duplicate: !confirmed });
  }

  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Événement invalide." }, { status: 400 });
  }

  const eventType = parsed.data.event ?? parsed.data.status ?? "payment.succeeded";
  const found = await locateInvoice(repository, parsed.data.gateway_reference);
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
    const invoice = (snapshot.annualInvoices ?? []).find((item) => item.id === found.invoiceId);
    if (!invoice) {
      return NextResponse.json({ ok: true, ignored: true });
    }
    const subscription =
      await repository.getSubscription(found.schoolId)
      ?? provisionalSubscription({
        schoolId: found.schoolId,
        academicYearLabel: invoice.academicYearLabel,
        trialEndsAt: snapshot.school.trialEndsAt ?? null,
        billedAmountXof: invoice.amountXof,
      });
    const confirmed = await confirmPaidInvoice(
      repository,
      invoice,
      subscription,
      parsed.data.provider_event_id,
      snapshot.annualSettings ?? readAnnualConfig(),
    );
    return NextResponse.json({ ok: true, duplicate: !confirmed });
  }

  const invoice = snapshot.invoices.find((item) => item.id === found.invoiceId);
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
