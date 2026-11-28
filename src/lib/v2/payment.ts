import { applyInvoicePaid, type SubscriptionState } from "./subscription";
import type {
  AnnualBillingSettings,
  AnnualInvoice,
  Subscription,
  SubscriptionInvoice,
  V2Config,
  V2Repository,
} from "./types";

/**
 * Confirmation d'un paiement annuel : événement idempotent, facture soldée,
 * abonnement activé et prolongé. Partagé entre le webhook et le checkout mock.
 */
export async function confirmPaidInvoice(
  repository: V2Repository,
  invoice: AnnualInvoice,
  subscription: Subscription,
  providerEventId: string,
  settings: AnnualBillingSettings,
): Promise<boolean> {
  const paid = await repository.markAnnualInvoicePaid({
    providerEventId,
    gatewayReference: invoice.gatewayReference ?? providerEventId,
  });
  if (!paid) return false;

  // L'événement n'est inséré qu'après la facture : un échec de soldage ne peut
  // pas consommer définitivement l'identifiant de l'événement passerelle.
  const recorded = await repository.appendGatewayEvent({
    schoolId: invoice.schoolId,
    invoiceId: invoice.id,
    providerEventId,
    eventType: "payment.succeeded",
  });
  if (!recorded) return false;

  await repository.upsertSubscription({
    schoolId: invoice.schoolId,
    academicYearId: subscription.academicYearId,
    academicYearLabel: paid.academicYearLabel || subscription.academicYearLabel,
    status: "active",
    trialEndsAt: subscription.trialEndsAt,
    periodStart: paid.periodStart,
    periodEnd: paid.periodEnd,
    billedStudents: paid.billedStudents || subscription.billedStudents,
    billedAmountXof: paid.amountXof,
  });
  // Le statut historique de l'école suit l'abonnement annuel pour les écritures V1.
  await repository.setSchoolSubscription(invoice.schoolId, "active", subscription.trialEndsAt);
  await repository.appendAudit({
    schoolId: invoice.schoolId,
    userId: "system",
    action: "subscription.invoice.paid",
    entity: "subscription_invoice",
    entityId: invoice.id,
    details: {
      event: "payment.succeeded",
      academicYearLabel: paid.academicYearLabel,
      graceDays: settings.graceDays,
    },
  });
  return true;
}

/** Confirmation des factures mensuelles V2 conservées pour l'historique. */
export async function confirmLegacyPaidInvoice(
  repository: V2Repository,
  invoice: SubscriptionInvoice,
  school: SubscriptionState,
  providerEventId: string,
  config: V2Config,
): Promise<boolean> {
  const paid = await repository.markInvoicePaid({
    providerEventId,
    gatewayReference: invoice.gatewayReference ?? providerEventId,
  });
  if (!paid) return false;

  const recorded = await repository.appendGatewayEvent({
    schoolId: invoice.schoolId,
    invoiceId: invoice.id,
    providerEventId,
    eventType: "payment.succeeded",
  });
  if (!recorded) return false;

  const updated = applyInvoicePaid(school, paid);
  await repository.setSchoolSubscription(
    invoice.schoolId,
    updated.subscriptionStatus,
    school.trialEndsAt,
  );
  await repository.appendAudit({
    schoolId: invoice.schoolId,
    userId: "system",
    action: "subscription.invoice.paid",
    entity: "subscription_invoice",
    entityId: invoice.id,
    details: { event: "payment.succeeded", graceDays: config.graceDays },
  });
  return true;
}
