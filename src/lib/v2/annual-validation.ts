export const OVERRIDE_REASON_MIN_LENGTH = 10;
export const OVERRIDE_REASON_MAX_LENGTH = 500;
export const OVERRIDE_REASON_ERROR = "Le motif doit contenir au moins 10 caractères.";

export function isValidOverrideReason(reason: string): boolean {
  const trimmed = reason.trim();
  return (
    trimmed.length >= OVERRIDE_REASON_MIN_LENGTH
    && trimmed.length <= OVERRIDE_REASON_MAX_LENGTH
  );
}
