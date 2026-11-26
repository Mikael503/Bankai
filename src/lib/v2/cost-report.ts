import { dateInTimeZone } from "@/lib/domain/dates";
import { capUsage, costSummary, type CapAlert } from "./cost";
import { BUSINESS_TIME_ZONE } from "./sending-policy";
import type { V2Config, V2Snapshot } from "./types";

export interface CostRow {
  schoolId: string;
  schoolName: string;
  month: string;
  sent: number;
  failed: number;
  estimatedXof: number;
  percent: number;
  alert: CapAlert;
}

export function alertLabel(alert: CapAlert): string {
  if (alert === "warning") return "80 % du plafond atteint";
  if (alert === "stop") return "Plafond atteint : envoi automatique arrêté";
  return "—";
}

/** Agrège les coûts du mois civil en cours, par école, sans donnée personnelle. */
export function buildCostRows(
  entries: Array<{ schoolId: string; schoolName: string; snapshot: V2Snapshot }>,
  config: V2Config,
  now: Date,
): CostRow[] {
  const today = dateInTimeZone(now, BUSINESS_TIME_ZONE);
  const month = today.slice(0, 7);

  return entries.map(({ schoolId, schoolName, snapshot }) => {
    const messages = snapshot.outbox.filter(
      (item) => dateInTimeZone(new Date(item.createdAt), BUSINESS_TIME_ZONE).slice(0, 7) === month,
    );
    const dayCount = messages.filter(
      (item) => dateInTimeZone(new Date(item.createdAt), BUSINESS_TIME_ZONE) === today,
    ).length;
    const summary = costSummary(messages, config.messageRateXof || snapshot.platformSettings.messageRateXof);
    const usage = capUsage(
      messages.length,
      dayCount,
      snapshot.messagingSettings.monthlyCap,
      snapshot.messagingSettings.dailyCap,
    );
    return {
      schoolId,
      schoolName,
      month,
      sent: summary.sent,
      failed: summary.failed,
      estimatedXof: summary.estimatedXof,
      percent: usage.percent,
      alert: usage.alert,
    };
  });
}
