import { daysBetween, hasPaidLicence, LICENCE_DEFAULTS } from "./licence";

export interface PurgeCandidateSchool {
  schoolId: string;
  subscriptionStatus: string;
  licencePaidAt: string | null;
  trialEndsAt: string | null;
  deletionMarkedAt?: string | null;
}

/**
 * Sélection pure des écoles réellement supprimables. Une école qui a payé sa
 * licence, ou dont le statut indique un accès actif, n'est jamais retenue.
 */
export function selectPurgeCandidates(
  schools: PurgeCandidateSchool[],
  today: string,
  retentionDays: number = LICENCE_DEFAULTS.dataRetentionDays,
): string[] {
  const retention = Math.max(0, Math.trunc(retentionDays));
  return schools
    .filter((school) => {
      if (hasPaidLicence(school.licencePaidAt)) return false;
      if (["active", "to_renew", "past_due"].includes(school.subscriptionStatus)) return false;
      if (!school.trialEndsAt) return false;
      return daysBetween(school.trialEndsAt, today) >= retention;
    })
    .map((school) => school.schoolId);
}

/** La purge réelle n'est possible que si l'exploitant l'a explicitement activée. */
export function purgeEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.PURGE_AUTOMATIQUE === "true";
}
