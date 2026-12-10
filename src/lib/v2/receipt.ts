/**
 * Règles pures du reçu de paiement : jeton public imprévisible,
 * numérotation lisible par école et lien envoyé au parent.
 */
import { randomBytes } from "node:crypto";

export const RECEIPT_NUMBER_PREFIX = "REC";

/** Jeton opaque : 18 octets aléatoires encodés en base64url (24 caractères). */
export function receiptToken(create: () => string = () => randomBytes(18).toString("base64url")): string {
  const raw = create().replace(/[^A-Za-z0-9_-]/g, "");
  return raw.length >= 16 ? raw : `${raw}${randomBytes(18).toString("base64url")}`.slice(0, 24);
}

/** Numéro lisible : REC-2026-00042. */
export function receiptNumber(year: number, sequence: number): string {
  const safeYear = Math.trunc(year);
  const safeSequence = Math.max(1, Math.trunc(sequence));
  return `${RECEIPT_NUMBER_PREFIX}-${safeYear}-${String(safeSequence).padStart(5, "0")}`;
}

/** Année civile du reçu dans le fuseau métier. */
export function receiptYear(today: string): number {
  const year = Number(today.slice(0, 4));
  return Number.isFinite(year) ? year : new Date().getFullYear();
}

/** Lien public du reçu, sans double slash. */
export function receiptUrl(appUrl: string, token: string): string {
  const base = appUrl.replace(/\/+$/, "");
  return `${base}/recu/${encodeURIComponent(token)}`;
}

/** Adresse publique de l'application, configurée par APP_URL. */
export function appUrlFromEnv(env: Record<string, string | undefined> = process.env): string {
  return (env.APP_URL ?? env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}
