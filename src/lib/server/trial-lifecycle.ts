import { dateInTimeZone } from "@/lib/domain/dates";
import { sendTrialEmail } from "@/lib/server/email";
import { trialStage } from "@/lib/v2/licence";
import { dueTrialEmails } from "@/lib/v2/trial-emails";
import type { V2Repository } from "@/lib/v2/types";

export interface TrialLifecycleResult {
  statusesUpdated: number;
  markedForDeletion: number;
  emailsSent: number;
  emailsDue: number;
}

/**
 * Cycle quotidien de l'essai : lecture seule à la fin de l'essai, marquage au
 * jour 46, puis e-mails dus (bienvenue, J-7, J-1, fin, J30, J53). Chaque envoi
 * est protégé par `email_log` (unique école + type) : deux passages le même
 * jour ne peuvent pas envoyer deux fois.
 */
export async function runTrialLifecycle(
  repository: V2Repository,
  now: Date,
): Promise<TrialLifecycleResult> {
  const today = dateInTimeZone(now, "Africa/Porto-Novo");
  const result: TrialLifecycleResult = {
    statusesUpdated: 0,
    markedForDeletion: 0,
    emailsSent: 0,
    emailsDue: 0,
  };

  for (const schoolId of await repository.listSchoolIds()) {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const school = snapshot.school;
    const stage = trialStage({
      trialEndsAt: school.trialEndsAt ?? null,
      today,
      licencePaidAt: school.licencePaidAt ?? null,
    });

    if (stage === "not_started" || stage === "paid") continue;

    if (stage !== "in_trial") {
      if (school.subscriptionStatus !== "suspended") {
        await repository.setSchoolSubscription(schoolId, "suspended", school.trialEndsAt ?? null);
        result.statusesUpdated += 1;
      }
      if ((stage === "deletion_marked" || stage === "purge_due") && !school.deletionMarkedAt) {
        await repository.setSchoolDeletionMarkedAt(schoolId, today);
        result.markedForDeletion += 1;
      }
    }

    const director =
      snapshot.profiles.find((profile) => profile.role === "director")
      ?? snapshot.profiles[0];
    if (!director?.email) continue;

    const sent = (snapshot.emailLog ?? []).map((entry) => entry.type);
    const due = dueTrialEmails({
      today,
      trialEndsAt: school.trialEndsAt ?? null,
      licencePaidAt: school.licencePaidAt ?? null,
      sent,
    });
    result.emailsDue += due.length;

    for (const type of due) {
      const ok = await sendTrialEmail({
        repository,
        schoolId,
        schoolName: school.name,
        directorName: school.directorName ?? director.fullName,
        recipient: director.email,
        trialEndsAt: school.trialEndsAt ?? null,
        type,
      });
      if (ok) result.emailsSent += 1;
    }
  }

  return result;
}
