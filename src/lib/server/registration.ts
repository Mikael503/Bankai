"use server";

import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { logStructured } from "@/lib/logger";
import { isDemoMode } from "@/lib/repository";
import { getV2Repository } from "@/lib/v2/repository";
import { currentWindow, rateLimitKey, requestIp } from "@/lib/v2/rate-limit";
import {
  isHoneypotFilled,
  SIGNUP_DEMO_DISABLED,
  SIGNUP_GENERIC_ERROR,
  SIGNUP_RESEND_NOTICE,
  SIGNUP_WHATSAPP_DUPLICATE,
  signupSchema,
} from "@/lib/v2/signup";

export interface RegistrationResult {
  ok: boolean;
  error?: string;
  notice?: string;
  email?: string;
}

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase n'est pas configuré.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function hashEmail(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

async function consumeLimit(key: string, windowSeconds: number, max: number): Promise<boolean> {
  const repository = getV2Repository();
  const windowStart = currentWindow(Date.now(), windowSeconds);
  return repository.consumeRateLimit(rateLimitKey(key, "signup", windowStart), windowStart, max);
}

/** Limitation par IP et par e-mail : minute et heure. */
async function allowSignup(ip: string, email: string): Promise<boolean> {
  const emailKey = hashEmail(email);
  const checks = await Promise.all([
    consumeLimit(`ip:${ip}`, 60, 5),
    consumeLimit(`ip:${ip}`, 3600, 20),
    consumeLimit(`email:${emailKey}`, 60, 2),
    consumeLimit(`email:${emailKey}`, 3600, 5),
  ]);
  return checks.every(Boolean);
}

/** L'URL de retour doit être absolue et connue de Supabase (voir docs/email.md). */
function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

function isDuplicateUserError(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes("already") || lower.includes("registered") || lower.includes("existe");
}

/**
 * Inscription libre d'une école. En mode démo, l'action est refusée : elle
 * nécessite Supabase Auth et la clé service. Aucun message ne révèle si une
 * adresse e-mail existe déjà.
 */
export async function registerSchoolAction(raw: unknown): Promise<RegistrationResult> {
  if (isDemoMode()) {
    return { ok: false, error: SIGNUP_DEMO_DISABLED };
  }

  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? SIGNUP_GENERIC_ERROR };
  }
  const input = parsed.data;

  if (isHoneypotFilled(input.website)) {
    return { ok: false, error: SIGNUP_GENERIC_ERROR };
  }

  const ip = requestIp(await headers());
  if (!(await allowSignup(ip, input.email))) {
    return {
      ok: false,
      error: "Trop de tentatives. Patientez une minute avant de réessayer.",
    };
  }

  const db = serviceClient();

  // Un numéro WhatsApp ne peut appartenir qu'à une seule école : message clair.
  const existingPhone = await db
    .from("schools")
    .select("id")
    .eq("whatsapp_phone_e164", input.whatsappPhone)
    .maybeSingle();
  if (existingPhone.data) {
    return { ok: false, error: SIGNUP_WHATSAPP_DUPLICATE };
  }

  const created = await db.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: false,
    user_metadata: {
      full_name: input.directorName,
      school_name: input.schoolName,
    },
  });

  if (created.error || !created.data.user) {
    if (isDuplicateUserError(created.error?.message ?? "")) {
      return { ok: false, error: SIGNUP_GENERIC_ERROR };
    }
    logStructured("error", "signup.user.failed", { reason: "auth" });
    return { ok: false, error: SIGNUP_GENERIC_ERROR };
  }

  const userId = created.data.user.id;
  const registered = await db.rpc("register_school_account", {
    p_user_id: userId,
    p_school_name: input.schoolName,
    p_city: input.city,
    p_director_name: input.directorName,
    p_whatsapp: input.whatsappPhone,
  });

  if (registered.error) {
    // Aucun compte orphelin : l'utilisateur Auth est supprimé si l'école n'a
    // pas pu être créée (doublon WhatsApp, e-mail déjà utilisé, etc.).
    await db.auth.admin.deleteUser(userId);
    const message = registered.error.message ?? "";
    if (message.includes("WHATSAPP_DEJA_UTILISE")) {
      return { ok: false, error: SIGNUP_WHATSAPP_DUPLICATE };
    }
    if (message.includes("EMAIL_DEJA_UTILISE")) {
      return { ok: false, error: SIGNUP_GENERIC_ERROR };
    }
    logStructured("error", "signup.school.failed", { reason: "rpc" });
    return { ok: false, error: SIGNUP_GENERIC_ERROR };
  }

  const schoolId = typeof registered.data === "string" ? registered.data : null;

  const resent = await db.auth.resend({
    type: "signup",
    email: input.email,
    options: { emailRedirectTo: `${appUrl()}/auth/confirmation` },
  });
  if (resent.error) {
    logStructured("error", "signup.confirmation.failed", { schoolId });
  }

  logStructured("info", "signup.created", { schoolId });

  return {
    ok: true,
    email: input.email,
    notice:
      "Compte créé. Vérifiez votre boîte e-mail pour confirmer l'adresse : l'essai de 30 jours démarre à la confirmation.",
  };
}

/** Renvoi de l'e-mail de confirmation : 1 par minute et 5 par heure. */export async function resendConfirmationAction(rawEmail: string): Promise<RegistrationResult> {
  if (isDemoMode()) {
    return { ok: false, error: SIGNUP_DEMO_DISABLED };
  }

  const email = String(rawEmail ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Adresse e-mail invalide." };
  }

  const ip = requestIp(await headers());
  const emailKey = hashEmail(email);
  const checks = await Promise.all([
    consumeLimit(`resend-ip:${ip}`, 60, 1),
    consumeLimit(`resend-ip:${ip}`, 3600, 5),
    consumeLimit(`resend-email:${emailKey}`, 60, 1),
    consumeLimit(`resend-email:${emailKey}`, 3600, 5),
  ]);
  if (!checks.every(Boolean)) {
    return {
      ok: false,
      error: "Trop de demandes. Patientez une minute avant de réessayer.",
    };
  }

  const db = serviceClient();
  const resent = await db.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${appUrl()}/auth/confirmation` },
  });
  if (resent.error) {
    logStructured("error", "signup.resend.failed", { reason: "auth" });
  }

  // Réponse toujours neutre : elle ne révèle pas si l'adresse existe.
  return { ok: true, notice: SIGNUP_RESEND_NOTICE };
}

/** Réinitialisation du mot de passe : lien envoyé par Supabase Auth. */
export async function requestPasswordResetAction(rawEmail: string): Promise<RegistrationResult> {
  if (isDemoMode()) {
    return { ok: false, error: SIGNUP_DEMO_DISABLED };
  }

  const email = String(rawEmail ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Adresse e-mail invalide." };
  }

  const ip = requestIp(await headers());
  const emailKey = hashEmail(email);
  const checks = await Promise.all([
    consumeLimit(`reset-ip:${ip}`, 60, 3),
    consumeLimit(`reset-ip:${ip}`, 3600, 10),
    consumeLimit(`reset-email:${emailKey}`, 3600, 3),
  ]);
  if (!checks.every(Boolean)) {
    return { ok: false, error: "Trop de demandes. Réessayez plus tard." };
  }

  const db = serviceClient();
  const sent = await db.auth.resetPasswordForEmail(email, {
    redirectTo: `${appUrl()}/connexion/nouveau-mot-de-passe`,
  });
  if (sent.error) {
    logStructured("error", "password_reset.failed", { reason: "auth" });
  }

  return {
    ok: true,
    notice:
      "Si cette adresse correspond à un compte, un lien de réinitialisation vient d'être envoyé.",
  };
}
