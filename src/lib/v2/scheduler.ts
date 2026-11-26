import { getReminderCandidates, type ReminderCandidate } from "@/lib/domain/reminders";
import { dateInTimeZone } from "@/lib/domain/dates";
import { makeIdempotencyKey } from "./idempotency";
import { BUSINESS_TIME_ZONE, evaluateSending, findGuardianForCandidate, type SendDecision } from "./sending-policy";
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
  let inserted = 0;
  let skipped = 0;

  for (const schoolId of schoolIds) {
    const snapshot = await repository.getV2Snapshot(schoolId);
    for (const candidate of buildOutboxCandidates(snapshot, now, config)) {
      const created = await repository.insertOutbox(candidate);
      if (created) inserted += 1;
      else skipped += 1;
    }
  }

  return { inserted, skipped };
}
