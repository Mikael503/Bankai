"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canAccessSchool } from "@/lib/domain/access";
import { dateInTimeZone } from "@/lib/domain/dates";
import { getRepository } from "@/lib/repository";
import { annualPeriod, inspectAnnualCheckout } from "@/lib/v2/annual-checkout";
import {
  priceForStudents,
  readAnnualConfig,
  resolveAnnualSettings,
} from "@/lib/v2/annual-pricing";
import { annualAccess, isRefundEligible } from "@/lib/v2/annual-status";
import {
  OVERRIDE_REASON_ERROR,
  OVERRIDE_REASON_MAX_LENGTH,
  OVERRIDE_REASON_MIN_LENGTH,
} from "@/lib/v2/annual-validation";
import { readV2Config } from "@/lib/v2/config";
import { createPaymentGateway } from "@/lib/v2/gateways/payment";
import { confirmPaidInvoice } from "@/lib/v2/payment";
import { getV2Repository } from "@/lib/v2/repository";
import type { Subscription, V21SubscriptionStatus } from "@/lib/v2/types";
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
  z.object({
    type: z.literal("setAnnualBillingSettings"),
    input: z.object({
      pricePerStudentAnnualXof: z.number().int().positive(),
      studentBracketSize: z.number().int().positive(),
      minimumBracketStudents: z.number().int().nonnegative(),
      bracketChangeThresholdPercent: z.number().int().min(1).max(100),
      trialDays: z.number().int().positive(),
      refundDays: z.number().int().positive(),
      graceDays: z.number().int().positive(),
      renewalNoticeDays: z.number().int().positive(),
    }),
  }),
  z.object({
    type: z.literal("setSchoolBillingOverride"),
    schoolId: uuid,
    pricePerStudentAnnualXof: z.number().int().positive().nullable(),
    studentBracketSize: z.number().int().positive().nullable(),
    minimumBracketStudents: z.number().int().nonnegative().nullable(),
    reason: z
      .string()
      .trim()
      .min(OVERRIDE_REASON_MIN_LENGTH, OVERRIDE_REASON_ERROR)
      .max(OVERRIDE_REASON_MAX_LENGTH),
  }),
  z.object({ type: z.literal("requestRefund"), invoiceId: uuid }),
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

  if (action.type === "setAnnualBillingSettings") {
    if (session.role !== "platform_admin") {
      return { ok: false, error: "Réservé à l'administration de la plateforme." };
    }
    await repository.setAnnualBillingSettings({
      patch: action.input,
      userId: session.userId,
    });
    revalidatePath("/admin/abonnements");
    revalidatePath("/abonnement");
    return { ok: true, notice: "Tarification annuelle enregistrée." };
  }

  if (action.type === "setSchoolBillingOverride") {
    if (session.role !== "platform_admin") {
      return { ok: false, error: "Réservé à l'administration de la plateforme." };
    }
    await repository.setSchoolBillingOverride({
      schoolId: action.schoolId,
      pricePerStudentAnnualXof: action.pricePerStudentAnnualXof,
      studentBracketSize: action.studentBracketSize,
      minimumBracketStudents: action.minimumBracketStudents,
      reason: action.reason,
      userId: session.userId,
    });
    revalidatePath("/admin/abonnements");
    revalidatePath("/abonnement");
    return { ok: true, notice: "Exception enregistrée avec son motif." };
  }

  if (action.type === "generateInvoice") {
    if (session.role !== "platform_admin") {
      return { ok: false, error: "Réservé à l'administration de la plateforme." };
    }
    const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
    const period = annualPeriod(today);
    const settings = await repository.getAnnualBillingSettings();
    const resolved = resolveAnnualSettings(
      settings,
      await repository.getSchoolBillingOverride(action.schoolId),
    );
    const students = await repository.countActiveStudents(action.schoolId);
    const price = priceForStudents({ students, ...resolved });
    const invoice = await repository.createAnnualInvoice({
      schoolId: action.schoolId,
      academicYearLabel: period.label,
      periodStart: period.start,
      periodEnd: period.end,
      amountXof: price.amountXof,
      billedStudents: price.billedStudents,
      unitPriceXof: resolved.pricePerStudentAnnualXof,
      bracketSize: resolved.studentBracketSize,
      prorated: false,
    });
    await repository.appendAudit({
      schoolId: action.schoolId,
      userId: session.userId,
      action: "subscription.invoice.create",
      entity: "subscription_invoice",
      entityId: invoice?.id ?? null,
      details: {
        amountXof: invoice?.amountXof ?? 0,
        billedStudents: invoice?.billedStudents ?? price.billedStudents,
        academicYearLabel: period.label,
        source: "v2.1",
      },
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
  const annualSettings = snapshot.annualSettings ?? readAnnualConfig();

  if (action.type === "requestRefund") {
    const invoice = (snapshot.annualInvoices ?? []).find(
      (item) => item.id === action.invoiceId,
    );
    if (!invoice || invoice.status !== "paid") {
      return { ok: false, error: "Facture annuelle payée introuvable." };
    }
    if (
      !isRefundEligible({
        paidAt: invoice.paidAt ?? invoice.createdAt,
        today: dateInTimeZone(new Date(), "Africa/Porto-Novo"),
        refundDays: annualSettings.refundDays,
      })
    ) {
      return { ok: false, error: "Délai de remboursement dépassé." };
    }
    await repository.requestAnnualRefund(action.invoiceId, userId);
    revalidatePath("/abonnement");
    return {
      ok: true,
      notice: `Demande de remboursement enregistrée. Traitement manuel sous ${annualSettings.refundDays} jours.`,
    };
  }

  const subscription = snapshot.subscription ?? await repository.getSubscription(schoolId);
  const access = annualAccess({
    status: subscription?.status ?? (snapshot.school.subscriptionStatus as V21SubscriptionStatus),
    trialEndsAt: subscription?.trialEndsAt ?? snapshot.school.trialEndsAt ?? null,
    periodEnd: subscription?.periodEnd ?? null,
    today: dateInTimeZone(new Date(), "Africa/Porto-Novo"),
    trialDays: annualSettings.trialDays,
    graceDays: annualSettings.graceDays,
    renewalNoticeDays: annualSettings.renewalNoticeDays,
  });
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
    const current = await repository.getV2Snapshot(schoolId);
    const message = current.outbox.find((item) => item.id === action.outboxMessageId);
    if (!message || message.schoolId !== schoolId) {
      return { ok: false, error: "Message introuvable." };
    }
    if (message.status !== "scheduled") {
      return { ok: false, error: "Seul un message planifié peut être annulé." };
    }
    await repository.updateOutbox(message.id, { status: "cancelled" });
    await audit(message.id, "outbox.cancel");
  } else if (action.type === "cancelAllOutbox") {
    const current = await repository.getV2Snapshot(schoolId);
    const scheduled = current.outbox.filter((item) => item.status === "scheduled");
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
    const current = await repository.getV2Snapshot(schoolId);
    if (!current.templates.some((item) => item.id === action.templateId && item.schoolId === schoolId)) {
      return { ok: false, error: "Modèle introuvable." };
    }
    await repository.setTemplateApproval(action.templateId, "approved");
    await audit(null, "template.approve");
  } else if (action.type === "recordConsent") {
    const current = await repository.getV2Snapshot(schoolId);
    const guardian = current.guardians.find(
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
      for (const message of current.outbox.filter(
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
    const resolved = resolveAnnualSettings(
      annualSettings,
      await repository.getSchoolBillingOverride(schoolId),
    );
    const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
    const period = subscription?.periodStart && subscription.periodEnd
      ? { start: subscription.periodStart, end: subscription.periodEnd, label: subscription.academicYearLabel }
      : annualPeriod(today);
    const students = await repository.countActiveStudents(schoolId);
    const price = subscription
      ? { billedStudents: subscription.billedStudents, amountXof: subscription.billedAmountXof }
      : priceForStudents({ students, ...resolved });
    const existingForPeriod = inspectAnnualCheckout(
      snapshot.annualInvoices ?? [],
      period.label,
    );
    if (existingForPeriod.kind === "paid") {
      return {
        ok: true,
        notice: "Cette année scolaire est déjà payée : aucun nouveau paiement n'est nécessaire.",
      };
    }
    const invoice = existingForPeriod.invoice
      ?? await repository.createAnnualInvoice({
        schoolId,
        academicYearLabel: period.label,
        periodStart: period.start,
        periodEnd: period.end,
        amountXof: price.amountXof,
        billedStudents: price.billedStudents,
        unitPriceXof: resolved.pricePerStudentAnnualXof,
        bracketSize: resolved.studentBracketSize,
        prorated: false,
      });
    if (!invoice) return { ok: false, error: "Impossible de créer la facture annuelle." };
    if (config.paymentGateway === "http" && invoice.amountXof <= 0) {
      return { ok: false, error: "Tarif annuel non configuré." };
    }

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
      const currentSubscription: Subscription = subscription ?? {
        id: "",
        schoolId,
        academicYearId: null,
        academicYearLabel: period.label,
        status: "trial",
        trialEndsAt: snapshot.school.trialEndsAt ?? null,
        periodStart: null,
        periodEnd: null,
        billedStudents: price.billedStudents,
        billedAmountXof: price.amountXof,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const confirmed = await confirmPaidInvoice(
        repository,
        { ...invoice, gatewayReference: reference },
        currentSubscription,
        `mock-${invoice.id}`,
        resolved,
      );
      notice = confirmed
        ? "Paiement simulé enregistré : l'abonnement annuel est activé."
        : "Ce paiement a déjà été enregistré.";
    }

    await repository.appendAudit({
      schoolId,
      userId,
      action: "subscription.checkout.start",
      entity: "subscription_invoice",
      entityId: invoice.id,
      details: { gateway: gateway.key, source: "v2.1" },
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
