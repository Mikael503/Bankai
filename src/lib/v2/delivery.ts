export type AttemptStatus = "scheduled" | "sending" | "sent" | "failed";

export interface AttemptState {
  status: AttemptStatus;
  attempts: number;
  retryAt: string | null;
}

const RETRY_DELAYS_MINUTES = [5, 30, 180];
const DEFINITIVE_ERRORS = new Set([
  "invalid_number",
  "no_whatsapp",
  "consent_missing",
  "provider_error",
]);

/** Décide du prochain statut après une tentative d'envoi ou un événement d'échec. */
export function nextAttempt(
  current: { status: string; attempts: number },
  errorCode: string | null,
  nowMs: number = Date.now(),
): AttemptState {
  if (!errorCode) {
    return { status: "sent", attempts: current.attempts, retryAt: null };
  }
  if (DEFINITIVE_ERRORS.has(errorCode)) {
    return { status: "failed", attempts: current.attempts, retryAt: null };
  }
  if (current.attempts >= 3) {
    return { status: "failed", attempts: current.attempts, retryAt: null };
  }
  const delay = RETRY_DELAYS_MINUTES[current.attempts] ?? 180;
  return {
    status: "scheduled",
    attempts: current.attempts + 1,
    retryAt: new Date(nowMs + delay * 60_000).toISOString(),
  };
}
