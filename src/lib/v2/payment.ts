import { applyInvoicePaid, type SubscriptionState } from "./subscription";
import type { SubscriptionInvoice, V2Config, V2Repository } from "./types";

/**
 * Confirmation d'un paiement : événement idempotent, facture soldée et période prolongée.
 * Partagé entre le webhook de la passerelle et l'adaptateur mock.
 */
export async function confirmPaidInvoice(
  repository: V2Repository,
  invoice: SubscriptionInvoice,
  school: SubscriptionState,
  providerEventId: string,
  config: V2Config,
): Promise<boolean> {
  const recorded = await repository.appendGatewayEvent({
    schoolId: invoice.schoolId,
    invoiceId: invoice.id,
    providerEventId,
    eventType: "payment.succeeded",
  });
  if (!recorded) return false;

  const paid = await repository.markInvoicePaid({
    providerEventId,
    gatewayReference: invoice.gatewayReference ?? providerEventId,
  });
  if (!paid) return false;

  const updated = applyInvoicePaid(school, paid);
  await repository.setSchoolSubscription(
    invoice.schoolId,
    updated.subscriptionStatus,
    updated.periodEnd,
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
