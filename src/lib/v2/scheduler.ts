import { getReminderCandidates, type ReminderCandidate } from "@/lib/domain/reminders";
import { dateInTimeZone } from "@/lib/domain/dates";
import { nextAttempt } from "./delivery";
import type { WhatsAppGateway } from "./gateways/whatsapp";
import { buildMetaTemplate } from "./meta-templates";
import { makeIdempotencyKey } from "./idempotency";
import { purgeExpiredData, type PurgeResult } from "./retention";
import { BUSINESS_TIME_ZONE, evaluateReceiptSending, evaluateSending, findGuardianForCandidate, type SendDecision } from "./sending-policy";
import type { OutboxCandidate, V2Config, V2Repository, V2Snapshot } from "./types";

export interface PreviewItem {
  candidate: ReminderCandidate;
  idempotencyKey: string;
  decision: SendDecision;
}

/** Aperçu pur : aucun accès base, aucun envoi, aucune écriture. */
export function buildPreview(
  snapshot: V2Snapshot,
  now: Date,
  config: V2Config,
): PreviewItem[] {
  return getReminderCandidates(snapshot, now, BUSINESS_TIME_ZONE).map((candidate) => {
    const date = dateInTimeZone(now, BUSINESS_TIME_ZONE);
    const idempotencyKey = makeIdempotencyKey({
      schoolId: snapshot.school.id,
      studentId: candidate.studentId,
      installmentId: candidate.installmentId,
      ruleKey: candidate.ruleKey,
      date,
    });
    return {
      candidate,
      idempotencyKey,
      decision: evaluateSending(snapshot, candidate, now, config, idempotencyKey),
    };
  });
}

/** Candidats réellement inscriptibles dans l'outbox. */
export function buildOutboxCandidates(
  snapshot: V2Snapshot,
  now: Date,
  config: V2Config,
): OutboxCandidate[] {
  return buildPreview(snapshot, now, config).flatMap(({ candidate, idempotencyKey, decision }) => {
    if (!decision.ok) return [];
    const guardian = findGuardianForCandidate(snapshot, candidate);
    if (!guardian || !candidate.messageText || !candidate.guardianPhoneE164) return [];
    return [{
      schoolId: snapshot.school.id,
      studentId: candidate.studentId,
      guardianId: guardian.id,
      installmentId: candidate.installmentId,
      ruleKey: candidate.ruleKey,
      idempotencyKey,
      messageText: candidate.messageText,
      phoneE164: candidate.guardianPhoneE164,
      costEstimateXof: config.messageRateXof,
      scheduledFor: now.toISOString(),
    }];
  });
}

export interface SchedulerResult {
  inserted: number;
  skipped: number;
  purged: PurgeResult;
}

/**
 * Passage quotidien : boucle sur toutes les écoles. L'unicité de la clé côté
 * repository rend une double exécution sans effet.
 */
export async function runDailyScheduler(
  repository: V2Repository,
  config: V2Config,
  now: Date,
): Promise<SchedulerResult> {
  const schoolIds = await repository.listSchoolIds();
  const today = dateInTimeZone(now, BUSINESS_TIME_ZONE);
  let inserted = 0;
  let skipped = 0;

  for (const schoolId of schoolIds) {
    const snapshot = await repository.getV2Snapshot(schoolId);
    // Les écoles en essai ou en lecture seule sont ignorées sans erreur :
    // aucune relance WhatsApp n'est préparée tant que la licence n'est pas réglée.
    const school = snapshot.school;
    const trialEnded = Boolean(school.trialEndsAt) && today > school.trialEndsAt!.slice(0, 10);
    if (
      school.subscriptionStatus === "trial"
      || school.subscriptionStatus === "suspended"
      || trialEnded
    ) {
      skipped += 1;
      continue;
    }
    for (const candidate of buildOutboxCandidates(snapshot, now, config)) {
      const created = await repository.insertOutbox(candidate);
      if (created) inserted += 1;
      else skipped += 1;
    }
  }

  const purged = await purgeExpiredData(repository, config, now);
  return { inserted, skipped, purged };
}

export interface DispatchResult {
  sent: number;
  failed: number;
  skipped: number;
}

/**
 * Décharge de la file : nouvelle vérification des règles juste avant l'appel réseau,
 * puis mise à jour du statut. Le mock rend le circuit complet testable sans envoi réel.
 */
export async function dispatchDueMessages(
  repository: V2Repository,
  gateway: WhatsAppGateway,
  config: V2Config,
  now: Date,
  options: { schoolId?: string } = {},
): Promise<DispatchResult> {
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  const schoolIds = await repository.listSchoolIds();
  for (const schoolId of options.schoolId
    ? schoolIds.filter((item) => item === options.schoolId)
    : schoolIds) {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const due = snapshot.outbox.filter(
      (message) =>
        message.status === "scheduled"
        && Date.parse(message.scheduledFor) <= now.getTime(),
    );

    for (const message of due) {
      const candidate: ReminderCandidate = {
        studentId: message.studentId,
        studentName: "Élève",
        className: "",
        guardianName: "",
        guardianPhoneE164: message.phoneE164,
        installmentId: message.installmentId ?? "",
        dueDate: message.scheduledFor.slice(0, 10),
        ruleKey: message.ruleKey === "receipt" ? "late" : message.ruleKey,
        amountXof: 1,
        messageText: message.messageText,
        blockedReason: null,
      };
      const decision = message.ruleKey === "receipt"
        ? evaluateReceiptSending(
          snapshot,
          { phoneE164: message.phoneE164, studentId: message.studentId },
          now,
          config,
        )
        : evaluateSending(
          { ...snapshot, outbox: snapshot.outbox.filter((item) => item.id !== message.id) },
          candidate,
          now,
          config,
        );

      if (!decision.ok) {
        await repository.updateOutbox(message.id, {
          status: "cancelled",
          lastErrorCode: decision.code,
        });
        skipped += 1;
        continue;
      }

      const template =
        config.whatsappAdapter === "meta"
          ? buildMetaTemplate(snapshot, message, now, config.whatsappTemplateLanguage) ?? undefined
          : undefined;
      const result = await gateway.send({
        idempotencyKey: message.idempotencyKey,
        phoneE164: message.phoneE164,
        message: message.messageText,
        schoolName: snapshot.school.name,
        template,
      });

      if (result.ok) {
        await repository.updateOutbox(message.id, {
          status: "sent",
          providerMessageId: result.providerMessageId ?? null,
          attempts: message.attempts + 1,
        });
        sent += 1;
        continue;
      }

      const next = nextAttempt(message, result.errorCode ?? "temporary", now.getTime());
      await repository.updateOutbox(message.id, {
        status: next.status,
        attempts: next.attempts,
        lastErrorCode: result.errorCode ?? "temporary",
        scheduledFor: next.retryAt ?? message.scheduledFor,
      });
      failed += 1;
    }
  }

  return { sent, failed, skipped };
}
