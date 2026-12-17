/**
 * Session parent : jeton signé HMAC-SHA256, sans mot de passe ni mot de passe
 * stocké. Le jeton ne contient que des identifiants et sa date d'expiration.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export interface ParentSession {
  accessId: string;
  schoolId: string;
  guardianId: string;
  phoneE164: string;
  /** Empreinte liée au hachage courant : une régénération coupe les sessions. */
  version: string;
  expiresAt: number;
}

interface ParentSessionPayload {
  a: string;
  s: string;
  g: string;
  p: string;
  v: string;
  e: number;
}

function base64url(value: Buffer | string): string {
  return Buffer.from(value).toString("base64url");
}

function signature(payload: string, secret: string): string {
  return base64url(createHmac("sha256", secret).update(`parent-session:${payload}`).digest());
}

/** Version de session dérivée du hachage courant, sans exposer ce hachage. */
export function parentAccessVersion(codeHash: string, secret: string): string {
  return base64url(
    createHmac("sha256", secret).update(`parent-access-version:${codeHash}`).digest(),
  ).slice(0, 22);
}

/** Jeton `charge.signature` ; null si le secret est absent (fonctionnalité coupée). */
export function signParentSession(
  input: Omit<ParentSession, "expiresAt">,
  secret: string,
  input2: { nowMs: number; days: number },
): string | null {
  if (!secret.trim()) return null;
  if (!input.accessId || !input.schoolId || !input.guardianId || !input.version) return null;
  const expiresAt = input2.nowMs + Math.max(1, Math.trunc(input2.days)) * 86_400_000;
  const payload: ParentSessionPayload = {
    a: input.accessId,
    s: input.schoolId,
    g: input.guardianId,
    p: input.phoneE164,
    v: input.version,
    e: expiresAt,
  };
  const encoded = base64url(JSON.stringify(payload));
  return `${encoded}.${signature(encoded, secret)}`;
}

/** Vérifie la signature (temps constant) puis l'expiration. */
export function verifyParentSession(
  token: string | null | undefined,
  secret: string,
  nowMs: number = Date.now(),
): ParentSession | null {
  if (!token || !secret.trim()) return null;
  const separator = token.indexOf(".");
  if (separator <= 0 || separator === token.length - 1) return null;
  const encoded = token.slice(0, separator);
  const received = token.slice(separator + 1);
  const expected = signature(encoded, secret);
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  if (receivedBuffer.length !== expectedBuffer.length) return null;
  if (!timingSafeEqual(receivedBuffer, expectedBuffer)) return null;

  let payload: ParentSessionPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as ParentSessionPayload;
  } catch {
    return null;
  }
  if (
    typeof payload?.a !== "string"
    || typeof payload?.s !== "string"
    || typeof payload?.g !== "string"
    || typeof payload?.p !== "string"
    || typeof payload?.v !== "string"
    || typeof payload?.e !== "number"
  ) {
    return null;
  }
  if (!payload.a || !payload.s || !payload.g || !payload.v) return null;
  if (!Number.isFinite(payload.e) || payload.e <= nowMs) return null;
  return {
    accessId: payload.a,
    schoolId: payload.s,
    guardianId: payload.g,
    phoneE164: payload.p,
    version: payload.v,
    expiresAt: payload.e,
  };
}
