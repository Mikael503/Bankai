/**
 * Règles pures de l'accès parent : code lisible à huit caractères, hachage lent
 * avec sel, empreinte d'unicité et verrouillage après échecs répétés.
 * Le code en clair n'est jamais stocké ni journalisé.
 */
import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

/** Alphabet sans 0, O, 1, I ni L : aucune confusion à la lecture. */
export const PARENT_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const PARENT_CODE_LENGTH = 8;
export const PARENT_MAX_FAILED_ATTEMPTS = 5;
export const PARENT_LOCK_MINUTES = 15;

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 32;
const SALT_BYTES = 16;

export type ParentIntPicker = (maxExclusive: number) => number;

/** Code aléatoire uniforme ; le tirage est injectable pour les tests. */
export function generateParentCode(pick: ParentIntPicker = randomInt): string {
  let code = "";
  for (let index = 0; index < PARENT_CODE_LENGTH; index += 1) {
    code += PARENT_CODE_ALPHABET[pick(PARENT_CODE_ALPHABET.length)];
  }
  return code;
}

/** Retire espaces et tirets, passe en majuscules ; ne valide pas le format. */
export function normalizeParentCode(raw: string): string {
  return raw.replace(/[\s-]/g, "").toUpperCase();
}

export function isParentCodeFormat(code: string): boolean {
  if (code.length !== PARENT_CODE_LENGTH) return false;
  return [...code].every((char) => PARENT_CODE_ALPHABET.includes(char));
}

function scrypt(code: string, salt: Buffer): Buffer {
  return scryptSync(code, salt, KEY_LENGTH, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
}

/** Hachage lent avec sel : `scrypt$N$r$p$sel$empreinte`, tout en base64. */
export function hashParentCode(code: string, salt: Buffer = randomBytes(SALT_BYTES)): string {
  const derived = scrypt(code, salt);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

interface ParsedHash {
  salt: Buffer;
  hash: Buffer;
  n: number;
  r: number;
  p: number;
}

function parseHash(stored: string): ParsedHash | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p)) return null;
  if (n <= 0 || r <= 0 || p <= 0) return null;
  try {
    return {
      salt: Buffer.from(parts[4], "base64"),
      hash: Buffer.from(parts[5], "base64"),
      n,
      r,
      p,
    };
  } catch {
    return null;
  }
}

/** Hachage factice utilisé pour égaliser le temps de réponse sans candidat. */
export const DUMMY_PARENT_CODE_HASH = hashParentCode("DUMMY000");

/** Comparaison à temps constant ; un hachage stocké illisible échoue toujours. */
export function verifyParentCode(code: string, stored: string): boolean {
  const parsed = parseHash(stored);
  if (!parsed || parsed.hash.length === 0) {
    // Travail équivalent : évite de distinguer « code inconnu » d'un échec.
    scryptSync(code, Buffer.from("parent-access-dummy"), KEY_LENGTH, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    });
    return false;
  }
  let derived: Buffer;
  try {
    derived = scryptSync(code, parsed.salt, parsed.hash.length, {
      N: parsed.n,
      r: parsed.r,
      p: parsed.p,
    });
  } catch {
    return false;
  }
  if (derived.length !== parsed.hash.length) return false;
  return timingSafeEqual(derived, parsed.hash);
}

/**
 * Empreinte d'unicité : HMAC clé par le secret serveur, uniquement pour
 * garantir qu'aucun code n'est attribué deux fois. Elle n'est pas exportée.
 */
export function parentCodeFingerprint(code: string, secret: string): string {
  return createHmac("sha256", secret).update(`parent-code:${code}`).digest("hex");
}

export function parentAccessLocked(lockedUntil: string | null, now: Date): boolean {
  if (!lockedUntil) return false;
  const value = new Date(lockedUntil).getTime();
  return Number.isFinite(value) && value > now.getTime();
}

/** Après un échec : compte plafonné et verrouillage de 15 minutes au 5e. */
export function nextParentFailure(input: {
  failedAttempts: number;
  now: Date;
}): { failedAttempts: number; lockedUntil: string | null } {
  const failedAttempts = Math.min(PARENT_MAX_FAILED_ATTEMPTS, input.failedAttempts + 1);
  if (failedAttempts < PARENT_MAX_FAILED_ATTEMPTS) {
    return { failedAttempts, lockedUntil: null };
  }
  const lockedUntil = new Date(
    input.now.getTime() + PARENT_LOCK_MINUTES * 60_000,
  ).toISOString();
  return { failedAttempts, lockedUntil };
}

export function resetParentFailures(): { failedAttempts: number; lockedUntil: null } {
  return { failedAttempts: 0, lockedUntil: null };
}
