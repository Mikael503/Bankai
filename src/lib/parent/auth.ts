/**
 * Vérification d'un code parent. Le résultat est toujours le même message :
 * rien ne révèle si le numéro existe, si l'école a un accès ou si le code est
 * faux. Un candidat absent exécute un hachage factice pour égaliser le temps.
 */
import { normalizeBeninPhone } from "@/lib/domain/phone";
import type { V2Repository } from "@/lib/v2/types";
import {
  DUMMY_PARENT_CODE_HASH,
  isParentCodeFormat,
  nextParentFailure,
  normalizeParentCode,
  parentAccessLocked,
  verifyParentCode,
} from "./code";
import { PARENT_GENERIC_ERROR } from "./config";
import type { ParentAccess } from "./types";

export type ParentSignInAttempt =
  | { ok: true; access: ParentAccess }
  | { ok: false; error: string };

type ParentAuthRepository = Pick<
  V2Repository,
  "listParentAccessByPhone" | "updateParentAccessState"
>;

export async function attemptParentSignIn(input: {
  repository: ParentAuthRepository;
  phone: string;
  code: string;
  now?: Date;
}): Promise<ParentSignInAttempt> {
  const now = input.now ?? new Date();
  const normalized = normalizeBeninPhone(input.phone);
  const code = normalizeParentCode(input.code);

  if (!normalized.ok || !isParentCodeFormat(code)) {
    // Même travail qu'une vérification réelle : pas de différence mesurable.
    verifyParentCode(code || "INCONNU0", DUMMY_PARENT_CODE_HASH);
    return { ok: false, error: PARENT_GENERIC_ERROR };
  }

  const candidates = (await input.repository.listParentAccessByPhone(normalized.e164))
    .filter((item) => !item.revokedAt);
  if (candidates.length === 0) {
    verifyParentCode(code, DUMMY_PARENT_CODE_HASH);
    return { ok: false, error: PARENT_GENERIC_ERROR };
  }

  let matched: ParentAccess | null = null;
  for (const candidate of candidates) {
    // Tous les candidats sont vérifiés, sans sortie anticipée.
    const valid = verifyParentCode(code, candidate.codeHash);
    if (valid && !matched && !parentAccessLocked(candidate.lockedUntil, now)) {
      matched = candidate;
    }
  }

  if (matched) {
    await input.repository.updateParentAccessState({
      accessId: matched.id,
      failedAttempts: 0,
      lockedUntil: null,
      lastUsedAt: now.toISOString(),
    });
    return { ok: true, access: matched };
  }

  for (const candidate of candidates) {
    if (parentAccessLocked(candidate.lockedUntil, now)) continue;
    const next = nextParentFailure({ failedAttempts: candidate.failedAttempts, now });
    await input.repository.updateParentAccessState({
      accessId: candidate.id,
      failedAttempts: next.failedAttempts,
      lockedUntil: next.lockedUntil,
      lastUsedAt: candidate.lastUsedAt,
    });
  }

  return { ok: false, error: PARENT_GENERIC_ERROR };
}
