import type { V21SubscriptionStatus } from "./types";

export const annualStatusLabels: Record<V21SubscriptionStatus, string> = {
  trial: "Essai",
  active: "Actif",
  to_renew: "À renouveler",
  past_due: "En retard",
  suspended: "Suspendu",
};
