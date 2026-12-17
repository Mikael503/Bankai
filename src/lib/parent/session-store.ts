/**
 * Lecture et vérification de la session parent côté serveur : la signature est
 * contrôlée, puis la ligne `parent_access` doit toujours être active.
 */
import { cookies } from "next/headers";
import type { V2Repository } from "@/lib/v2/types";
import { parentFeatureEnabled, PARENT_SESSION_COOKIE, type ParentConfig } from "./config";
import { timingSafeEqual } from "node:crypto";
import { parentAccessVersion, verifyParentSession, type ParentSession } from "./session";
import type { ParentAccess } from "./types";

export async function currentParentSession(
  config: ParentConfig,
  nowMs: number = Date.now(),
): Promise<ParentSession | null> {
  if (!parentFeatureEnabled(config)) return null;
  const store = await cookies();
  return verifyParentSession(
    store.get(PARENT_SESSION_COOKIE)?.value ?? null,
    config.secret,
    nowMs,
  );
}

/**
 * Un accès révoqué, déplacé d'école ou de numéro, ou dont le code a été
 * régénéré ne donne plus rien : la session reste liée au hachage courant.
 */
export async function activeParentAccess(
  session: ParentSession,
  repository: Pick<V2Repository, "getParentAccessById">,
  secret: string,
): Promise<ParentAccess | null> {
  if (!secret.trim()) return null;
  const access = await repository.getParentAccessById(session.accessId);
  if (!access || access.revokedAt) return null;
  if (access.schoolId !== session.schoolId) return null;
  if (access.guardianId !== session.guardianId) return null;
  if (access.phoneE164 !== session.phoneE164) return null;
  const expected = Buffer.from(parentAccessVersion(access.codeHash, secret));
  const received = Buffer.from(session.version);
  if (expected.length !== received.length) return null;
  if (!timingSafeEqual(expected, received)) return null;
  return access;
}
