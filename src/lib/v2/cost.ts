import type { OutboxMessage } from "./types";

export interface CostSummary {
  sent: number;
  failed: number;
  estimatedXof: number;
}

export type CapAlert = "none" | "warning" | "stop";

/** Seuls les messages réellement émis et non annulés sont comptés. */
export function costSummary(messages: OutboxMessage[], rateXof: number): CostSummary {
  const sent = messages.filter((item) => ["sent", "delivered", "read"].includes(item.status)).length;
  const failed = messages.filter((item) => item.status === "failed").length;
  return { sent, failed, estimatedXof: sent * rateXof };
}

function usagePercent(count: number, cap: number): number {
  if (cap <= 0) return 0;
  return Math.round((count / cap) * 100);
}

/** Alerte à 80 %, arrêt à 100 %. Un plafond à zéro signifie « non configuré ». */
export function capUsage(
  monthCount: number,
  dayCount: number,
  monthlyCap: number,
  dailyCap: number,
): { percent: number; alert: CapAlert } {
  const percent = Math.max(
    usagePercent(monthCount, monthlyCap),
    usagePercent(dayCount, dailyCap),
  );
  if (percent >= 100) return { percent, alert: "stop" };
  if (percent >= 80) return { percent, alert: "warning" };
  return { percent, alert: "none" };
}
