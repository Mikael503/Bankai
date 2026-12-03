import type { BalanceStatus } from "@/lib/domain/balance";
import { statusClass } from "@/lib/ui";

type StatutBadgeProps = {
  statut: BalanceStatus;
  size?: "sm" | "md";
  className?: string;
};

const sizeStyles = {
  sm: "px-2 py-0.5 text-xs",
  md: "px-2.5 py-1 text-sm",
} as const;

/** Pastille de statut d'un élève, alignée sur les jetons de couleur du thème. */
export function StatutBadge({ statut, size = "md", className = "" }: StatutBadgeProps) {
  return (
    <span className={`badge ${sizeStyles[size]} ${statusClass(statut)} ${className}`.trim()}>
      {statut}
    </span>
  );
}
