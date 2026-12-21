import { applyInvoicePaid, type SubscriptionState } from "./subscription";
import { maintenanceDueAtFromPayment } from "./licence";
import type {
  AnnualBillingSettings,
  AnnualInvoice,
  Subscription,
  SubscriptionInvoice,
  V2Config,
  V2Repository,
} from "./types";

/**
 * Abonnement provisoire d'une école qui vient de s'inscrire et n'a pas encore
 * de ligne `subscriptions` : le premier paiement (mock ou webhook FedaPay)
 * l'upserte en actif.
 */
export function provisionalSubscription(input: {
  schoolId: string;
  academicYearLabel: string;
  trialEndsAt: string | null;
  billedAmountXof: number;
}): Subscription {
  const timestamp = new Date().toISOString();
  return {
    id: "",
    schoolId: input.schoolId,
    academicYearId: null,
    academicYearLabel: input.academicYearLabel,
    status: "trial",
    trialEndsAt: input.trialEndsAt,
    periodStart: null,
    periodEnd: null,
    billedStudents: 0,
    billedAmountXof: input.billedAmountXof,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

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
  // Une facture déjà soldée n'est jamais recréditée par une seconde transaction.
  if (invoice.status === "paid" || invoice.paidAt) return false;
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

  const invoiceKind = invoice.invoiceKind ?? "annual";
  if (invoiceKind === "licence" || invoiceKind === "maintenance") {
    // Une licence réglée ouvre la maintenance un an plus tard et annule toute
    // suppression programmée. Une maintenance réglée repousse l'échéance d'un an.
    const paidAt = (paid.paidAt ?? new Date().toISOString()).slice(0, 10);
    await repository.setLicencePaid({
      schoolId: invoice.schoolId,
      paidAt,
      maintenanceDueAt: maintenanceDueAtFromPayment(paidAt),
    });
  }

  await repository.appendAudit({
    schoolId: invoice.schoolId,
    userId: "system",
    action: "subscription.invoice.paid",
    entity: "subscription_invoice",
    entityId: invoice.id,
    details: {
      event: "payment.succeeded",
      academicYearLabel: paid.academicYearLabel,
      invoiceKind,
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
  if (invoice.status === "paid" || invoice.paidAt) return false;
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
