"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getRepository } from "@/lib/repository";
import { readV2Config } from "@/lib/v2/config";
import { consumeRateLimit, requestIp } from "@/lib/v2/rate-limit";
import { getV2Repository } from "@/lib/v2/repository";
import { droitsParStatut, effectiveStatus } from "@/lib/v2/status-rights";
import { dateInTimeZone } from "@/lib/domain/dates";
import { canAccessSchool, canPerformAction } from "@/lib/domain/access";
import { issuePaymentReceipt } from "@/lib/server/receipts";
import { appUrlFromEnv, receiptUrl, receiptYear } from "@/lib/v2/receipt";
import { firstValidationMessage, parseDomainAction, parseGlobalAction } from "@/lib/validation";
import type { DomainAction, GlobalAction, Session } from "@/lib/types";

export interface ActionResult {
  ok: boolean;
  error?: string;
  /** Reçu émis après un paiement : lien public et état de l'envoi. */
  receiptUrl?: string;
  receiptNumber?: string;
  receiptMessage?: string;
  receiptSent?: boolean;
  receiptReason?: string;
  receiptPhone?: string | null;
}

async function currentSession(): Promise<Session | null> {
  return getRepository().getSession();
}



/** Lien public du reçu d'un paiement existant, créé à la demande si besoin. */
export async function getPaymentReceiptLink(
  paymentId: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const session = await currentSession();
  if (!session?.schoolId) return { ok: false, error: "Session expirée." };
  const snapshot = await getRepository().getSnapshot(session.schoolId);
  const payment = snapshot.payments.find(
    (item) => item.id === paymentId && item.schoolId === session.schoolId,
  );
  if (!payment) return { ok: false, error: "Paiement introuvable." };

  const today = dateInTimeZone(new Date(), "Africa/Porto-Novo");
  try {
    const receipt = await getV2Repository().ensurePaymentReceipt({
      schoolId: session.schoolId,
      paymentId,
      year: receiptYear(today),
    });
    if (!receipt) return { ok: false, error: "Reçu indisponible pour ce paiement." };
    return { ok: true, url: receiptUrl(appUrlFromEnv(), receipt.token) };
  } catch {
    return { ok: false, error: "Reçu indisponible : migration à appliquer." };
  }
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
    const createdId = await getRepository().apply(session.schoolId, session.userId, action);
    revalidatePath("/");
    if (action.type === "recordPayment" && createdId) {
      // Le paiement est déjà enregistré : un échec du reçu (table absente,
      // passerelle indisponible) ne doit jamais faire croire à un échec.
      try {
        const snapshot = await getRepository().getSnapshot(session.schoolId);
        const receipt = await issuePaymentReceipt({
          snapshot,
          v2,
          paymentId: createdId,
          studentId: action.input.studentId,
          amountXof: action.input.amountXof,
          paidAt: action.input.paidAt,
        });
        if (receipt) {
          return {
            ok: true,
            receiptUrl: receipt.url,
            receiptNumber: receipt.number,
            receiptMessage: receipt.message,
            receiptSent: receipt.sent,
            receiptReason: receipt.reason,
            receiptPhone: receipt.phoneE164,
          };
        }
      } catch {
        // Reçu indisponible : le paiement reste valide et le bouton manuel
        // de la fiche élève permettra de réessayer.
      }
    }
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
