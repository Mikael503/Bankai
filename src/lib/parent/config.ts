/**
 * Configuration de l'espace parent. Le secret de session est obligatoire :
 * sans lui, la fonctionnalité refuse de s'activer (comme les webhooks).
 */
export const PARENT_SESSION_COOKIE = "sf-parent";
export const PARENT_SESSION_DAYS = 14;
export const PARENT_DISABLED_ERROR = "Espace parent indisponible pour le moment.";
export const PARENT_GENERIC_ERROR = "Numéro ou code incorrect.";
export const PARENT_RATE_LIMIT_ERROR = "Trop de tentatives. Réessayez dans un instant.";

export interface ParentConfig {
  secret: string;
  sessionDays: number;
}

export function readParentConfig(
  env: Record<string, string | undefined> = process.env,
): ParentConfig {
  return {
    secret: env.PARENT_SESSION_SECRET ?? "",
    sessionDays: PARENT_SESSION_DAYS,
  };
}

export function parentFeatureEnabled(config: ParentConfig): boolean {
  return config.secret.trim().length > 0;
}
