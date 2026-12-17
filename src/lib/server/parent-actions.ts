"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { normalizeBeninPhone } from "@/lib/domain/phone";
import { attemptParentSignIn } from "@/lib/parent/auth";
import {
  PARENT_DISABLED_ERROR,
  PARENT_GENERIC_ERROR,
  PARENT_RATE_LIMIT_ERROR,
  PARENT_SESSION_COOKIE,
  parentFeatureEnabled,
  readParentConfig,
} from "@/lib/parent/config";
import { parentAccessVersion, signParentSession } from "@/lib/parent/session";
import { readV2Config } from "@/lib/v2/config";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import type { ActionResult } from "./actions";

const signInSchema = z.object({
  phone: z.string().trim().min(1).max(40),
  code: z.string().trim().min(1).max(40),
});

/**
 * Connexion du parent : numéro normalisé + code remis par l'école.
 * Toute erreur renvoie le même message, sans révéler l'existence du numéro.
 */
export async function parentSignIn(raw: unknown): Promise<ActionResult> {
  const config = readParentConfig();
  if (!parentFeatureEnabled(config)) {
    return { ok: false, error: PARENT_DISABLED_ERROR };
  }

  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: PARENT_GENERIC_ERROR };

  const repository = getV2Repository();
  const v2Config = readV2Config();
  const ip = requestIp(await headers());

  if (!(await consumeRateLimit(repository, ip, "/parent", v2Config))) {
    return { ok: false, error: PARENT_RATE_LIMIT_ERROR };
  }

  const normalized = normalizeBeninPhone(parsed.data.phone);
  if (normalized.ok) {
    const phoneAllowed = await consumeRateLimit(
      repository,
      normalized.e164,
      "/parent-numero",
      v2Config,
    );
    if (!phoneAllowed) {
      return { ok: false, error: PARENT_RATE_LIMIT_ERROR };
    }
  }

  const attempt = await attemptParentSignIn({
    repository,
    phone: parsed.data.phone,
    code: parsed.data.code,
  });
  if (!attempt.ok) return { ok: false, error: attempt.error };

  const token = signParentSession(
    {
      accessId: attempt.access.id,
      schoolId: attempt.access.schoolId,
      guardianId: attempt.access.guardianId,
      phoneE164: attempt.access.phoneE164,
      version: parentAccessVersion(attempt.access.codeHash, config.secret),
    },
    config.secret,
    { nowMs: Date.now(), days: config.sessionDays },
  );
  if (!token) return { ok: false, error: PARENT_DISABLED_ERROR };

  const store = await cookies();
  store.set(PARENT_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/parent",
    maxAge: config.sessionDays * 86_400,
  });

  revalidatePath("/parent");
  return { ok: true };
}

/** Déconnexion : le cookie est supprimé, la ligne d'accès reste en base. */
export async function parentSignOut(): Promise<void> {
  const store = await cookies();
  store.delete({ name: PARENT_SESSION_COOKIE, path: "/parent" });
  revalidatePath("/parent");
}
