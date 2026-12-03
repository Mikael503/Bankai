/**
 * Droits accordés à une école selon son statut d'abonnement.
 * Les valeurs françaises sont celles du cahier des charges ; la projection
 * depuis l'enum de la base reste centralisée ici.
 */
import { daysBetween } from "./licence";

export type AccessStatus = "essai" | "actif" | "grace" | "lecture_seule";

export interface StatusRights {
  peutEnregistrerPaiements: boolean;
  peutModifierEleves: boolean;
  peutEnvoyerRelances: boolean;
  estEnLectureSeule: boolean;
  peutConsulter: boolean;
  peutExporter: boolean;
}

/** Projette un statut stocké en base vers le vocabulaire métier français. */
export function statusFromDb(status: string | null | undefined): AccessStatus {
  switch (status) {
    case "active":
    case "to_renew":
      return "actif";
    case "past_due":
      return "grace";
    case "suspended":
      return "lecture_seule";
    case "trial":
    default:
      return "essai";
  }
}

/**
 * Statut effectif à la date du jour. Une école en essai dont la date est
 * dépassée passe immédiatement en lecture seule : l'essai n'a pas de délai
 * de grâce, contrairement à une facture de maintenance impayée.
 */
export function effectiveStatus(input: {
  status: string | null | undefined;
  trialEndsAt: string | null;
  periodEnd?: string | null;
  today: string;
  graceDays: number;
}): AccessStatus {
  const base = statusFromDb(input.status);
  if (base === "essai") {
    if (input.trialEndsAt && daysBetween(input.trialEndsAt, input.today) > 0) {
      return "lecture_seule";
    }
    return "essai";
  }
  if (base === "actif" && input.periodEnd) {
    const overdue = daysBetween(input.periodEnd, input.today);
    if (overdue > Math.max(0, input.graceDays)) return "lecture_seule";
    if (overdue > 0) return "grace";
  }
  return base;
}

/**
 * Règles pures, consultées par les Server Actions, le planificateur et
 * l'interface. En cas de statut inconnu, on retombe sur l'essai : les relances
 * restent interdites tant que le statut n'est pas explicitement actif.
 */
export function droitsParStatut(status: AccessStatus): StatusRights {
  switch (status) {
    case "actif":
    case "grace":
      return {
        peutEnregistrerPaiements: true,
        peutModifierEleves: true,
        peutEnvoyerRelances: true,
        estEnLectureSeule: false,
        peutConsulter: true,
        peutExporter: true,
      };
    case "lecture_seule":
      return {
        peutEnregistrerPaiements: false,
        peutModifierEleves: false,
        peutEnvoyerRelances: false,
        estEnLectureSeule: true,
        peutConsulter: true,
        peutExporter: true,
      };
    case "essai":
    default:
      return {
        peutEnregistrerPaiements: true,
        peutModifierEleves: true,
        peutEnvoyerRelances: false,
        estEnLectureSeule: false,
        peutConsulter: true,
        peutExporter: true,
      };
  }
}
