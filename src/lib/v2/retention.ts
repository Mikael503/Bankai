import { logStructured } from "@/lib/logger";
import type { V2Config, V2Repository } from "./types";

export interface PurgeResult {
  messages: number;
  events: number;
  consents: number;
}

/** Purge quotidienne : 90 jours pour les messages/événements, 24 mois pour les consentements. */
export async function purgeExpiredData(
  repository: V2Repository,
  config: V2Config,
  now: Date,
): Promise<PurgeResult> {
  const result = await repository.purgeExpired({
    eventsDays: config.retentionEventsDays,
    consentsMonths: config.retentionConsentMonths,
    now,
  });
  logStructured("info", "v2.retention.purge", {
    messages: result.messages,
    events: result.events,
    consents: result.consents,
  });
  return result;
}
