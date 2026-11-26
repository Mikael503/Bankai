"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canAccessSchool } from "@/lib/domain/access";
import { getRepository } from "@/lib/repository";
import { getV2Repository } from "@/lib/v2/repository";
import { firstValidationMessage } from "@/lib/validation";
import type { ActionResult } from "./actions";

const uuid = z.string().uuid("Identifiant invalide.");
const hour = z.number().int().min(0).max(23);

const v2ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("cancelOutboxMessage"), outboxMessageId: uuid }),
  z.object({ type: z.literal("cancelAllOutbox") }),
  z.object({
    type: z.literal("setMessagingSettings"),
    input: z.object({
      autoEnabled: z.boolean(),
      sendHour: hour,
      quietHoursStart: hour,
      quietHoursEnd: hour,
      dailyCap: z.number().int().min(1).max(10_000),
      monthlyCap: z.number().int().min(1).max(100_000),
    }),
  }),
  z.object({ type: z.literal("approveTemplate"), templateId: uuid }),
]);

export type V2Action = z.infer<typeof v2ActionSchema>;

/** Point d'entrée unique des écritures V2 : zod, session, rôle, repository, audit. */
export async function submitV2Action(raw: unknown): Promise<ActionResult> {
  let action: V2Action;
  try {
    action = v2ActionSchema.parse(raw);
  } catch (error) {
    return { ok: false, error: firstValidationMessage(error) };
  }

  const session = await getRepository().getSession();
  if (!session?.schoolId) return { ok: false, error: "Session expirée, reconnectez-vous." };
  if (!canAccessSchool(session, session.schoolId)) {
    return { ok: false, error: "Accès à cette école refusé." };
  }

  const repository = getV2Repository();
  const schoolId = session.schoolId;
  const userId = session.userId;

  async function audit(outboxMessageId: string | null, type: string): Promise<void> {
    await repository.appendAudit({
      schoolId,
      userId,
      action: type,
      entity: "outbox_message",
      entityId: outboxMessageId,
      details: { source: "v2" },
    });
  }

  if (action.type === "cancelOutboxMessage") {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const message = snapshot.outbox.find((item) => item.id === action.outboxMessageId);
    if (!message || message.schoolId !== schoolId) {
      return { ok: false, error: "Message introuvable." };
    }
    if (message.status !== "scheduled") {
      return { ok: false, error: "Seul un message planifié peut être annulé." };
    }
    await repository.updateOutbox(message.id, { status: "cancelled" });
    await audit(message.id, "outbox.cancel");
  } else if (action.type === "cancelAllOutbox") {
    const snapshot = await repository.getV2Snapshot(schoolId);
    const scheduled = snapshot.outbox.filter((item) => item.status === "scheduled");
    for (const message of scheduled) {
      await repository.updateOutbox(message.id, { status: "cancelled" });
      await audit(message.id, "outbox.cancel_all");
    }
  } else if (action.type === "setMessagingSettings") {
    if (session.role !== "director") {
      return { ok: false, error: "Réservé au directeur." };
    }
    await repository.setMessagingSettings(schoolId, action.input);
    await audit(null, "messaging_settings.update");
  } else if (action.type === "approveTemplate") {
    if (session.role !== "director") {
      return { ok: false, error: "Réservé au directeur." };
    }
    const snapshot = await repository.getV2Snapshot(schoolId);
    if (!snapshot.templates.some((item) => item.id === action.templateId && item.schoolId === schoolId)) {
      return { ok: false, error: "Modèle introuvable." };
    }
    await repository.setTemplateApproval(action.templateId, "approved");
    await audit(null, "template.approve");
  }

  revalidatePath("/envois/apercu");
  revalidatePath("/reglages");
  revalidatePath("/messages");
  return { ok: true };
}
