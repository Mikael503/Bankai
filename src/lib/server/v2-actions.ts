"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canAccessSchool } from "@/lib/domain/access";
import { dateInTimeZone } from "@/lib/domain/dates";
import { getRepository } from "@/lib/repository";
import { readV2Config } from "@/lib/v2/config";
import { createPaymentGateway } from "@/lib/v2/gateways/payment";
import { confirmPaidInvoice } from "@/lib/v2/payment";
import { getV2Repository } from "@/lib/v2/repository";
import { advanceSubscription, nextBillingPeriod } from "@/lib/v2/subscription";
import { firstValidationMessage } from "@/lib/validation";
import type { ActionResult } from "./actions";

const uuid = z.string().uuid("Identifiant invalide.");
const hour = z.number().int().min(0).max(23);

const v2ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("cancelOutboxMessage"), outboxMessageId: uuid }),
  z.object({ type: z.literal("cancelAllOutbox") }),
  z.object({
    type: z.literal("setMessagingSettings"),
    input: z.object({
      autoEnabled: z.boolean(),
      sendHour: hour,
      quietHoursStart: hour,
      quietHoursEnd: hour,
      dailyCap: z.number().int().min(1).max(10_000),
      monthlyCap: z.number().int().min(1).max(100_000),
    }),
  }),
  z.object({ type: z.literal("approveTemplate"), templateId: uuid }),
  z.object({
    type: z.literal("recordConsent"),
    guardianId: uuid,
    action: z.enum(["granted", "withdrawn"]),
    source: z.enum(["staff", "form"]),
  }),
  z.object({ type: z.literal("setGlobalSending"), enabled: z.boolean() }),
  z.object({ type: z.literal("setGraceDays"), days: z.number().int().min(0).max(365) }),
  z.object({ type: z.literal("generateInvoice"), schoolId: uuid }),
  z.object({ type: z.literal("startCheckout") }),
]);

export type V2Action = z.infer<typeof v2ActionSchema>;

/** Point d'entrée unique des écritures V2 : zod, session, rôle, repository, audit. */
export async function submitV2Action(
  raw: unknown,
): Promise<ActionResult & { url?: string; notice?: string }> {
  let action: V2Action;
  try {
    action = v2ActionSchema.parse(raw);
  } catch (error) {
    return { ok: false, error: firstValidationMessage(error) };
  }

  const session = await getRepository().getSession();
  if (!session) return { ok: false, error: "Session expirée, reconnectez-vous." };

  const repository = getV2Repository();

  if (action.type === "setGlobalSending") {
    if (session.role !== "platform_admin") {
      return { ok: false, error: "Réservé à l'administration de la plateforme." };
    }
    await repository.setGlobalSending(action.enabled);
    await repository.appendAudit({
      schoolId: null,
      userId: session.userId,
      action: action.enabled ? "platform.sending.enable" : "platform.sending.disable",
      entity: "platform_settings",
      entityId: null,
      details: { enabled: action.enabled },
    });
    revalidatePath("/admin/couts");
    return { ok: true };
  }

  const config = readV2Config();

  if (action.type === "setGraceDays") {
    if (session.role !== "platform_admin") {
      return { ok: false, error: "Réservé à l'administration de la plateforme." };
    }
    await repository.setGraceDays(action.days);
    await repository.appendAudit({
      schoolId: null,
      userId: session.userId,
      action: "platform.grace_days.update",
      entity: "platform_settings",
      entityId: null,
      details: { days: action.days },
    });
    revalidatePath("/admin");
    revalidatePath("/abonnement");
    return { ok: true };
  }

  if (action.type === "generateInvoice") {
    if (session.role !== "platform_admin") {
      return { ok: false, error: "Réservé à l'administration de la plateforme." };
    }
    const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
    const invoice = await repository.createInvoice({
      schoolId: action.schoolId,
      periodStart: today,
      periodEnd: nextBillingPeriod(today).periodEnd,
      amountXof: config.subscriptionPriceXof,
    });
    await repository.appendAudit({
      schoolId: action.schoolId,
      userId: session.userId,
      action: "subscription.invoice.create",
      entity: "subscription_invoice",
      entityId: invoice.id,
      details: { amountXof: invoice.amountXof },
    });
    revalidatePath("/admin");
    revalidatePath("/abonnement");
    return { ok: true };
  }

  if (!session.schoolId) return { ok: false, error: "Session expirée, reconnectez-vous." };
  if (!canAccessSchool(session, session.schoolId)) {
    return { ok: false, error: "Accès à cette école refusé." };
  }

  const schoolId = session.schoolId;
  const userId = session.userId;
  const snapshot = await repository.getV2Snapshot(schoolId);
  const schoolState = {
    subscriptionStatus: snapshot.school.subscriptionStatus ?? "trial",
    trialEndsAt: snapshot.school.trialEndsAt ?? null,
  };
  const access = advanceSubscription(
    schoolState,
    dateInTimeZone(new Date(), "Africa/Porto-Novo"),
    snapshot.platformSettings.graceDays ?? config.graceDays,
  );
  if (access.readOnly && action.type !== "startCheckout") {
    return {
      ok: false,
      error: "Compte suspendu : lecture seule. Régularisez l'abonnement pour écrire à nouveau.",
    };
  }

  async function audit(outboxMessageId: string | null, type: string): Promise<void> {
    await repository.appendAudit({
      schoolId,
      userId,
      action: type,
      entity: "outbox_message",
      entityId: outboxMessageId,
      details: { source: "v2" },
    });
  }

  if (action.type === "cancelOutboxMessage") {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const message = snapshot.outbox.find((item) => item.id === action.outboxMessageId);
    if (!message || message.schoolId !== schoolId) {
      return { ok: false, error: "Message introuvable." };
    }
    if (message.status !== "scheduled") {
      return { ok: false, error: "Seul un message planifié peut être annulé." };
    }
    await repository.updateOutbox(message.id, { status: "cancelled" });
    await audit(message.id, "outbox.cancel");
  } else if (action.type === "cancelAllOutbox") {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const scheduled = snapshot.outbox.filter((item) => item.status === "scheduled");
    for (const message of scheduled) {
      await repository.updateOutbox(message.id, { status: "cancelled" });
      await audit(message.id, "outbox.cancel_all");
    }
  } else if (action.type === "setMessagingSettings") {
    if (session.role !== "director") {
      return { ok: false, error: "Réservé au directeur." };
    }
    await repository.setMessagingSettings(schoolId, action.input);
    await audit(null, "messaging_settings.update");
  } else if (action.type === "approveTemplate") {
    if (session.role !== "director") {
      return { ok: false, error: "Réservé au directeur." };
    }
    const snapshot = await repository.getV2Snapshot(schoolId);
    if (!snapshot.templates.some((item) => item.id === action.templateId && item.schoolId === schoolId)) {
      return { ok: false, error: "Modèle introuvable." };
    }
    await repository.setTemplateApproval(action.templateId, "approved");
    await audit(null, "template.approve");
  } else if (action.type === "recordConsent") {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const guardian = snapshot.guardians.find(
      (item) => item.id === action.guardianId && item.schoolId === schoolId,
    );
    if (!guardian) return { ok: false, error: "Parent introuvable." };

    await repository.recordConsent({
      schoolId,
      guardianId: guardian.id,
      action: action.action,
      source: action.source,
      recordedBy: userId,
    });
    await repository.updateGuardianConsent(
      guardian.id,
      action.action === "granted",
      action.action === "granted"
        ? dateInTimeZone(new Date(), "Africa/Porto-Novo")
        : null,
    );

    if (action.action === "withdrawn") {
      for (const message of snapshot.outbox.filter(
        (item) => item.guardianId === guardian.id && item.status === "scheduled",
      )) {
        await repository.updateOutbox(message.id, {
          status: "cancelled",
          lastErrorCode: "consent_missing",
        });
      }
    }

    await repository.appendAudit({
      schoolId,
      userId,
      action: `consent.${action.action}`,
      entity: "guardian",
      entityId: guardian.id,
      details: { source: action.source },
    });
    revalidatePath(`/eleves/${guardian.studentId}`);
  } else if (action.type === "startCheckout") {
    if (config.paymentGateway === "http" && config.subscriptionPriceXof <= 0) {
      return { ok: false, error: "Tarif d'abonnement non configuré." };
    }

    const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
    const existing = snapshot.invoices.find((item) => item.status === "due");
    const invoice = existing ?? await repository.createInvoice({
      schoolId,
      periodStart: today,
      periodEnd: nextBillingPeriod(today).periodEnd,
      amountXof: config.subscriptionPriceXof,
    });

    const gateway = createPaymentGateway({
      gateway: config.paymentGateway,
      url: config.paymentApiUrl,
      apiKey: config.paymentApiKey,
    });
    const checkout = await gateway.createCheckout({
      schoolId,
      invoiceId: invoice.id,
      amountXof: invoice.amountXof,
    });
    if (!checkout.ok) {
      return { ok: false, error: checkout.error ?? "Paiement indisponible." };
    }

    const reference = checkout.reference ?? `ref-${invoice.id}`;
    await repository.setInvoiceGatewayReference(invoice.id, reference);
    let notice: string | undefined;
    if (config.paymentGateway === "mock") {
      const confirmed = await confirmPaidInvoice(
        repository,
        { ...invoice, gatewayReference: reference },
        schoolState,
        `mock-${invoice.id}`,
        config,
      );
      notice = confirmed
        ? "Paiement simulé enregistré : la période d'abonnement est prolongée."
        : "Ce paiement a déjà été enregistré.";
    }

    await repository.appendAudit({
      schoolId,
      userId,
      action: "subscription.checkout.start",
      entity: "subscription_invoice",
      entityId: invoice.id,
      details: { gateway: gateway.key, source: "v2" },
    });
    revalidatePath("/abonnement");
    revalidatePath("/admin");
    return { ok: true, url: checkout.url, notice };
  }

  revalidatePath("/envois/apercu");
  revalidatePath("/reglages");
  revalidatePath("/messages");
  revalidatePath("/consentements");
  return { ok: true };
}
