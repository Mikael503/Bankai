import { dateInTimeZone } from "@/lib/domain/dates";
import type { ConsentAction, ConsentSource, V2Snapshot } from "./types";

const BUSINESS_TIME_ZONE = "Africa/Porto-Novo";
const OPT_OUT_WORDS = new Set([
  "stop",
  "arret",
  "arrete",
  "desabonner",
  "desabonne",
  "desabonnez",
  "desabonnement",
]);

/** Détecte STOP/ARRET/ARRÊT/DESABONNER sans confondre « stoppe » avec la commande. */
export function detectOptOut(body: string): boolean {
  const normalized = body
    .toLocaleLowerCase("fr-FR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return normalized
    .split(/[^a-z]+/)
    .filter(Boolean)
    .some((word) => OPT_OUT_WORDS.has(word));
}

/** Applique un changement de consentement en mémoire, sans écriture. */
export function applyConsentChange(
  snapshot: V2Snapshot,
  guardianId: string,
  action: ConsentAction,
  source: ConsentSource,
  recordedBy: string,
  now: Date = new Date(),
): V2Snapshot {
  const granted = action === "granted";
  return {
    ...snapshot,
    guardians: snapshot.guardians.map((guardian) =>
      guardian.id === guardianId
        ? {
            ...guardian,
            whatsappConsent: granted,
            consentDate: granted ? dateInTimeZone(now, BUSINESS_TIME_ZONE) : null,
          }
        : guardian,
    ),
    consentEvents: [
      ...snapshot.consentEvents,
      {
        id: `consent-${now.getTime()}-${guardianId}`,
        schoolId: snapshot.school.id,
        guardianId,
        action,
        source,
        recordedBy,
        createdAt: now.toISOString(),
      },
    ],
  };
}
