"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getRepository, isDemoMode } from "@/lib/repository";
import { readV2Config } from "@/lib/v2/config";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import { droitsParStatut, effectiveStatus } from "@/lib/v2/status-rights";
import { buildReceiptMessage } from "@/lib/domain/reminders";
import { dateInTimeZone } from "@/lib/domain/dates";
import { canAccessSchool, canPerformAction } from "@/lib/domain/access";
import { firstValidationMessage, parseDomainAction, parseGlobalAction } from "@/lib/validation";
import type { DomainAction, GlobalAction, Session } from "@/lib/types";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

async function currentSession(): Promise<Session | null> {
  return getRepository().getSession();
}

export async function demoMode(): Promise<boolean> {
  return isDemoMode();
}

export async function getReceiptMessage(input: {
  studentId: string;
  amountXof: number;
  paidAt: string;
}): Promise<{ ok: boolean; message?: string; phoneE164?: string | null; error?: string }> {
  const session = await currentSession();
  if (!session?.schoolId) return { ok: false, error: "Session expirée." };
  const snapshot = await getRepository().getSnapshot(session.schoolId);
  const student = snapshot.students.find((item) => item.id === input.studentId);
  if (!student) return { ok: false, error: "Élève introuvable." };
  if (!Number.isInteger(input.amountXof) || input.amountXof <= 0) return { ok: false, error: "Montant invalide." };

  return {
    ok: true,
    message: buildReceiptMessage(snapshot, student, input.paidAt, input.amountXof),
    phoneE164: snapshot.guardians.find((item) => item.studentId === student.id && item.isPrimary)?.phoneE164 ?? null,
  };
}

export async function signInAction(email: string, password: string): Promise<ActionResult> {
  if (
    !(await consumeRateLimit(
      getV2Repository(),
      requestIp(await headers()),
      "/connexion",
      readV2Config(),
    ))
  ) {
    return { ok: false, error: "Trop de tentatives de connexion. Réessayez dans un instant." };
  }

  try {
    await getRepository().signIn(email, password);
  } catch (error) {
    return { ok: false, error: firstValidationMessage(error) };
  }
  revalidatePath("/");
  redirect("/");
}

export async function signOutAction(): Promise<void> {
  await getRepository().signOut();
  revalidatePath("/");
  redirect("/connexion");
}

export async function submitDomainAction(raw: unknown): Promise<ActionResult> {
  let action: DomainAction;
  try {
    action = parseDomainAction(raw);
  } catch (error) {
    return { ok: false, error: firstValidationMessage(error) };
  }

  const session = await currentSession();
  if (!session || !session.schoolId) return { ok: false, error: "Session expirée. Reconnectez-vous." };
  if (!canAccessSchool(session, session.schoolId)) return { ok: false, error: "Accès refusé à cette école." };
  if (!canPerformAction(session, action.type)) {
    return { ok: false, error: "Cette action est réservée au directeur." };
  }

  const v2 = await getV2Repository().getV2Snapshot(session.schoolId);
  const status = effectiveStatus({
    status: v2.school.subscriptionStatus ?? "trial",
    trialEndsAt: v2.school.trialEndsAt ?? null,
    periodEnd: v2.subscription?.periodEnd ?? null,
    today: dateInTimeZone(new Date(), "Africa/Porto-Novo"),
    graceDays: v2.platformSettings.graceDays ?? readV2Config().graceDays,
  });
  const rights = droitsParStatut(status);
  if (rights.estEnLectureSeule) {
    return {
      ok: false,
      error: "Compte en lecture seule. Réglez la licence pour écrire à nouveau.",
    };
  }
  if (
    (action.type === "createReminder" || action.type === "confirmReminderSent")
    && !rights.peutEnvoyerRelances
  ) {
    return {
      ok: false,
      error: "Les relances WhatsApp sont disponibles après la souscription.",
    };
  }

  try {
    await getRepository().apply(session.schoolId, session.userId, action);
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: firstValidationMessage(error) };
  }
}

export async function submitGlobalAction(raw: unknown): Promise<ActionResult> {
  let action: GlobalAction;
  try {
    action = parseGlobalAction(raw);
  } catch (error) {
    return { ok: false, error: firstValidationMessage(error) };
  }

  const session = await currentSession();
  if (!session || session.role !== "platform_admin") {
    return { ok: false, error: "Accès réservé à l'administration de la plateforme." };
  }

  try {
    await getRepository().applyGlobal(session.userId, action);
    revalidatePath("/admin");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: firstValidationMessage(error) };
  }
}
