/**
 * Émission d'un reçu de paiement : jeton public, numéro, lien et envoi
 * automatique du message WhatsApp transactionnel au parent.
 */
import { dateInTimeZone } from "@/lib/domain/dates";
import { buildReceiptMessage } from "@/lib/domain/reminders";
import type { SchoolSnapshot } from "@/lib/types";
import { readV2Config } from "@/lib/v2/config";
import { createWhatsAppGateway } from "@/lib/v2/gateways/whatsapp";
import { appUrlFromEnv, receiptUrl, receiptYear } from "@/lib/v2/receipt";
import { getV2Repository } from "@/lib/v2/repository";
import { dispatchDueMessages } from "@/lib/v2/scheduler";
import { evaluateReceiptSending } from "@/lib/v2/sending-policy";
import type { V2Snapshot } from "@/lib/v2/types";

export interface ReceiptDelivery {
  url: string;
  number: string;
  message: string;
  phoneE164: string | null;
  sent: boolean;
  reason?: string;
}

const TIME_ZONE = "Africa/Porto-Novo";

/**
 * Crée le reçu (ou retrouve celui du paiement), construit le message avec son
 * lien puis tente l'envoi automatique. Renvoie null si le reçu ne peut pas
 * être créé (table absente, paiement inconnu) sans faire échouer le paiement.
 */
export async function issuePaymentReceipt(input: {
  snapshot: SchoolSnapshot;
  v2: V2Snapshot;
  paymentId: string;
  studentId: string;
  amountXof: number;
  paidAt: string;
  now?: Date;
}): Promise<ReceiptDelivery | null> {
  const now = input.now ?? new Date();
  const repository = getV2Repository();
  const config = readV2Config();
  const year = receiptYear(dateInTimeZone(now, TIME_ZONE));

  let receipt;
  try {
    receipt = await repository.ensurePaymentReceipt({
      schoolId: input.snapshot.school.id,
      paymentId: input.paymentId,
      year,
    });
  } catch {
    // La table peut ne pas encore exister (migration non appliquée) :
    // le paiement reste valide, seul le reçu est indisponible.
    return null;
  }
  if (!receipt) return null;

  const student = input.snapshot.students.find((item) => item.id === input.studentId);
  if (!student) return null;

  const url = receiptUrl(appUrlFromEnv(), receipt.token);
  // Le snapshot peut déjà contenir le paiement : on le retire pour que
  // buildReceiptMessage ajoute le montant une seule fois.
  const snapshotForMessage: SchoolSnapshot = {
    ...input.snapshot,
    payments: input.snapshot.payments.filter((item) => item.id !== input.paymentId),
  };
  const message = buildReceiptMessage(
    snapshotForMessage,
    student,
    input.paidAt,
    input.amountXof,
    now,
    TIME_ZONE,
    url,
  );

  const guardian =
    input.snapshot.guardians.find((item) => item.studentId === student.id && item.isPrimary)
    ?? input.snapshot.guardians.find((item) => item.studentId === student.id);

  const base = {
    url,
    number: receipt.number,
    message,
    phoneE164: guardian?.phoneE164 ?? null,
  };

  if (!guardian) {
    return { ...base, sent: false, reason: "Aucun parent enregistré." };
  }
  if (!guardian.phoneE164) {
    return { ...base, sent: false, reason: "Aucun numéro WhatsApp valide pour le parent." };
  }

  const decision = evaluateReceiptSending(
    input.v2,
    { phoneE164: guardian.phoneE164, studentId: student.id },
    now,
    config,
  );
  if (!decision.ok) {
    return { ...base, sent: false, reason: decision.reason };
  }

  const inserted = await repository.insertOutbox({
    schoolId: input.snapshot.school.id,
    studentId: student.id,
    guardianId: guardian.id,
    installmentId: null,
    ruleKey: "receipt",
    idempotencyKey: `receipt:${input.paymentId}`,
    messageText: message,
    phoneE164: guardian.phoneE164,
    costEstimateXof: config.messageRateXof,
    scheduledFor: now.toISOString(),
  });
  if (!inserted) {
    return {
      ...base,
      sent: false,
      reason: "Envoi automatique indisponible : lien à partager manuellement.",
    };
  }

  const gateway = createWhatsAppGateway({
    adapter: config.whatsappAdapter,
    enabled: config.productionSending || config.allowedTestNumbers.length > 0,
    url: config.whatsappApiUrl,
    token: config.whatsappApiToken,
    phoneNumberId: config.whatsappPhoneNumberId,
  });
  const dispatched = await dispatchDueMessages(repository, gateway, config, now, {
    schoolId: input.snapshot.school.id,
  });

  return {
    ...base,
    sent: dispatched.sent > 0,
    reason: dispatched.sent > 0 ? undefined : "Envoi automatique en attente.",
  };
}
