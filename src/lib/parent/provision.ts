/**
 * Création d'un accès parent par l'école : code à usage unique d'affichage,
 * empreinte d'unicité, hachage lent et journal d'audit sans le code.
 */
import { appUrlFromEnv } from "@/lib/v2/receipt";
import type { V2Repository } from "@/lib/v2/types";
import { generateParentCode, hashParentCode, parentCodeFingerprint } from "./code";
import { parentWhatsAppLink } from "./portal";

export interface ProvisionParentAccessInput {
  repository: Pick<
    V2Repository,
    "listParentAccess" | "upsertParentAccessCode" | "appendAudit"
  >;
  schoolId: string;
  schoolName: string;
  guardian: {
    id: string;
    phoneE164: string | null;
    studentId: string;
  };
  userId: string;
  secret: string;
}

export type ProvisionParentAccessResult =
  | {
      ok: true;
      code: string;
      parentUrl: string;
      whatsappUrl: string;
      regenerated: boolean;
    }
  | { ok: false; error: string };

const COLLISION_RETRIES = 5;

export async function provisionParentAccess(
  input: ProvisionParentAccessInput,
): Promise<ProvisionParentAccessResult> {
  if (!input.secret.trim()) {
    return {
      ok: false,
      error:
        "Espace parent indisponible : configuration incomplète (PARENT_SESSION_SECRET).",
    };
  }
  if (!input.guardian.phoneE164) {
    return { ok: false, error: "Aucun numéro valide pour ce contact parent." };
  }

  const before = await input.repository.listParentAccess(input.schoolId);
  const existing = before.find((item) => item.guardianId === input.guardian.id);
  const parentUrl = `${appUrlFromEnv()}/parent`;

  for (let attempt = 0; attempt < COLLISION_RETRIES; attempt += 1) {
    const code = generateParentCode();
    const access = await input.repository.upsertParentAccessCode({
      schoolId: input.schoolId,
      guardianId: input.guardian.id,
      phoneE164: input.guardian.phoneE164,
      codeHash: hashParentCode(code),
      codeFingerprint: parentCodeFingerprint(code, input.secret),
    });
    if (!access) continue;

    await input.repository.appendAudit({
      schoolId: input.schoolId,
      userId: input.userId,
      action: existing ? "parent_access.regenerate" : "parent_access.generate",
      entity: "guardian",
      entityId: input.guardian.id,
      details: { studentId: input.guardian.studentId },
    });

    return {
      ok: true,
      code,
      parentUrl,
      whatsappUrl: parentWhatsAppLink({
        phoneE164: input.guardian.phoneE164,
        code,
        parentUrl,
        schoolName: input.schoolName,
      }),
      regenerated: Boolean(existing),
    };
  }

  return { ok: false, error: "Génération du code impossible. Réessayez." };
}
