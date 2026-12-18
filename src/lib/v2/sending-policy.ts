import { dateInTimeZone } from "@/lib/domain/dates";
import type { ReminderCandidate } from "@/lib/domain/reminders";
import type { Guardian } from "@/lib/types";
import { readAnnualConfig } from "./annual-pricing";
import { annualAccess } from "./annual-status";
import type { V21SubscriptionStatus, V2Config, V2Snapshot } from "./types";

export type SendDecision = { ok: true } | { ok: false; code: string; reason: string };

export const BUSINESS_TIME_ZONE = "Africa/Porto-Novo";

/** Heure civile dans le fuseau métier (0-23), sans ambiguïté sur UTC. */
export function hourInTimeZone(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "0";
  return Number(hour);
}

/** Plage calme pouvant chevaucher minuit (par exemple 20 h – 7 h). */
export function isQuietHour(hour: number, start: number, end: number): boolean {
  return start <= end ? hour >= start && hour < end : hour >= start || hour < end;
}

export function findGuardianForCandidate(
  snapshot: V2Snapshot,
  candidate: ReminderCandidate,
): Guardian | undefined {
  return snapshot.guardians.find(
    (guardian) =>
      guardian.studentId === candidate.studentId
      && guardian.phoneE164 === candidate.guardianPhoneE164,
  ) ?? snapshot.guardians.find(
    (guardian) =>
      guardian.studentId === candidate.studentId && guardian.isPrimary,
  );
}

/**
 * Un parent est joignable dès qu'un numéro valide est enregistré ; seul un
 * refus explicite (dernier événement « withdrawn », ou indicateur à false)
 * bloque les envois.
 */
function hasOptedOut(snapshot: V2Snapshot, guardian: Guardian | undefined): boolean {
  if (!guardian) return true;
  const latest = snapshot.consentEvents
    .filter((event) => event.guardianId === guardian.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (latest) return latest.action === "withdrawn";
  return guardian.whatsappConsent === false;
}

/**
 * Toutes les conditions doivent être vraies pour autoriser un envoi.
 * En cas de doute, le message est bloqué avec une raison lisible en français.
 */
export function evaluateSending(
  snapshot: V2Snapshot,
  candidate: ReminderCandidate,
  now: Date,
  config: V2Config,
  idempotencyKey?: string,
): SendDecision {
  const allowed =
    config.productionSending
    || config.allowedTestNumbers.includes(candidate.guardianPhoneE164 ?? "");
  if (!allowed) {
    return { ok: false, code: "sending_disabled", reason: "Envoi réel désactivé." };
  }

  if (!snapshot.platformSettings.globalSendingEnabled) {
    return {
      ok: false,
      code: "global_disabled",
      reason: "Envoi automatique désactivé sur la plateforme.",
    };
  }

  const settings = snapshot.annualSettings ?? readAnnualConfig();
  const today = dateInTimeZone(now, BUSINESS_TIME_ZONE);
  const access = annualAccess({
    status: (snapshot.school.subscriptionStatus ?? "trial") as V21SubscriptionStatus,
    trialEndsAt: snapshot.school.trialEndsAt ?? null,
    periodEnd: snapshot.subscription?.periodEnd ?? null,
    today,
    trialDays: settings.trialDays,
    graceDays: settings.graceDays,
    renewalNoticeDays: settings.renewalNoticeDays,
  });
  if (access.status === "trial") {
    return {
      ok: false,
      code: "reminders_not_in_trial",
      reason: "Les relances WhatsApp sont disponibles après la souscription.",
    };
  }

  if (!access.sendingEnabled) {
    return {
      ok: false,
      code: "subscription_inactive",
      reason: "Abonnement suspendu : envois automatiques coupés.",
    };
  }

  if (!snapshot.messagingSettings.autoEnabled) {
    return {
      ok: false,
      code: "school_disabled",
      reason: "Envoi automatique désactivé pour l'école.",
    };
  }

  const guardian = findGuardianForCandidate(snapshot, candidate);
  if (
    hasOptedOut(snapshot, guardian)
    || candidate.blockedReason === "désinscription WhatsApp"
  ) {
    return { ok: false, code: "consent_missing", reason: "Parent désinscrit de WhatsApp." };
  }

  if (!candidate.guardianPhoneE164 || candidate.blockedReason === "numéro invalide") {
    return { ok: false, code: "invalid_number", reason: "Numéro de téléphone invalide." };
  }

  if (candidate.amountXof <= 0) {
    return { ok: false, code: "no_amount_due", reason: "Aucun montant à régler." };
  }

  const template = snapshot.templates.find(
    (item) => item.ruleKey === candidate.ruleKey && item.approvalStatus === "approved",
  );
  if (!template) {
    return { ok: false, code: "template_not_approved", reason: "Modèle de message non approuvé." };
  }

  const hour = hourInTimeZone(now, BUSINESS_TIME_ZONE);
  if (
    isQuietHour(
      hour,
      snapshot.messagingSettings.quietHoursStart,
      snapshot.messagingSettings.quietHoursEnd,
    )
  ) {
    return { ok: false, code: "quiet_hours", reason: "Heures calmes actives." };
  }

  const month = today.slice(0, 7);
  const active = snapshot.outbox.filter((item) => item.status !== "cancelled");
  const sentToday = active.filter(
    (item) => dateInTimeZone(new Date(item.createdAt), BUSINESS_TIME_ZONE) === today,
  ).length;
  const sentThisMonth = active.filter(
    (item) => dateInTimeZone(new Date(item.createdAt), BUSINESS_TIME_ZONE).slice(0, 7) === month,
  ).length;

  if (
    sentToday >= snapshot.messagingSettings.dailyCap
    || sentThisMonth >= snapshot.messagingSettings.monthlyCap
  ) {
    return { ok: false, code: "cap_reached", reason: "Plafond d'envoi atteint." };
  }

  if (idempotencyKey && snapshot.outbox.some((item) => item.idempotencyKey === idempotencyKey)) {
    return { ok: false, code: "duplicate", reason: "Message déjà planifié." };
  }

  return { ok: true };
}

/**
 * Un reçu est un message transactionnel : il part même pendant l'essai et
 * hors des heures calmes, mais le consentement, la validité du numéro et les
 * plafonds restent vérifiés. En mode mock, l'envoi est simulé.
 */
export function evaluateReceiptSending(
  snapshot: V2Snapshot,
  message: { phoneE164: string | null; studentId: string },
  now: Date,
  config: V2Config,
): SendDecision {
  const phone = message.phoneE164 ?? "";
  const allowed =
    config.productionSending
    || config.whatsappAdapter === "mock"
    || config.allowedTestNumbers.includes(phone);
  if (!allowed) {
    return { ok: false, code: "sending_disabled", reason: "Envoi réel désactivé." };
  }

  if (snapshot.school.subscriptionStatus === "suspended") {
    return {
      ok: false,
      code: "subscription_inactive",
      reason: "Abonnement suspendu : envois automatiques coupés.",
    };
  }

  // L'interrupteur global coupe les envois réels ; le mode mock reste utilisable
  // pour vérifier le circuit complet sans envoi.
  if (config.whatsappAdapter === "http" && !snapshot.platformSettings.globalSendingEnabled) {
    return {
      ok: false,
      code: "global_disabled",
      reason: "Envoi automatique désactivé sur la plateforme.",
    };
  }

  if (!phone) {
    return { ok: false, code: "invalid_number", reason: "Numéro de téléphone invalide." };
  }

  const guardian =
    snapshot.guardians.find(
      (item) => item.studentId === message.studentId && item.phoneE164 === phone,
    ) ?? snapshot.guardians.find((item) => item.studentId === message.studentId && item.isPrimary);
  if (hasOptedOut(snapshot, guardian)) {
    return { ok: false, code: "consent_missing", reason: "Parent désinscrit de WhatsApp." };
  }

  const today = dateInTimeZone(now, BUSINESS_TIME_ZONE);
  const month = today.slice(0, 7);
  const active = snapshot.outbox.filter((item) => item.status !== "cancelled");
  const sentToday = active.filter(
    (item) => dateInTimeZone(new Date(item.createdAt), BUSINESS_TIME_ZONE) === today,
  ).length;
  const sentThisMonth = active.filter(
    (item) => dateInTimeZone(new Date(item.createdAt), BUSINESS_TIME_ZONE).slice(0, 7) === month,
  ).length;
  if (
    sentToday >= snapshot.messagingSettings.dailyCap
    || sentThisMonth >= snapshot.messagingSettings.monthlyCap
  ) {
    return { ok: false, code: "cap_reached", reason: "Plafond d'envoi atteint." };
  }

  return { ok: true };
}
