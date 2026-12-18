import type { V2Config, V2Repository } from "./types";
import { detectOptOut } from "./consent";
import { createWhatsAppGateway } from "./gateways/whatsapp";
import { phoneMatchesDigits } from "./meta-webhooks";

export const OPT_OUT_CONFIRMATION_TEXT =
  "Votre désabonnement est confirmé. Vous ne recevrez plus de rappels automatiques.";

export interface InboundEventInput {
  providerEventId: string;
  schoolId: string;
  guardianId: string;
  body: string;
  phoneE164: string | null;
}

export interface InboundResult {
  duplicate: boolean;
  optOut: boolean;
}

/** Retrouve l'école et le responsable correspondant à un numéro Meta. */
export async function findGuardianByPhone(
  repository: V2Repository,
  phoneDigits: string,
): Promise<{ schoolId: string; guardianId: string; phoneE164: string | null } | null> {
  for (const id of await repository.listSchoolIds()) {
    const snapshot = await repository.getV2Snapshot(id);
    const guardian = snapshot.guardians.find((item) =>
      phoneMatchesDigits(item.phoneE164, phoneDigits),
    );
    if (guardian) {
      return { schoolId: id, guardianId: guardian.id, phoneE164: guardian.phoneE164 };
    }
  }
  return null;
}

/**
 * Enregistre un message entrant et applique la désinscription si STOP/ARRET/
 * DESABONNER est détecté. Idempotent par identifiant d'événement fournisseur.
 */
export async function handleInboundEvent(
  repository: V2Repository,
  config: V2Config,
  input: InboundEventInput,
): Promise<InboundResult> {
  const snapshot = await repository.getV2Snapshot(input.schoolId);
  if (snapshot.inboundMessages.some((item) => item.providerEventId === input.providerEventId)) {
    return { duplicate: true, optOut: false };
  }

  const isOptOut = detectOptOut(input.body);
  await repository.appendInboundMessage({
    schoolId: input.schoolId,
    guardianId: input.guardianId,
    providerEventId: input.providerEventId,
    body: input.body,
    isOptOut,
  });

  if (!isOptOut) {
    return { duplicate: false, optOut: false };
  }

  await repository.recordConsent({
    schoolId: input.schoolId,
    guardianId: input.guardianId,
    action: "withdrawn",
    source: "inbound",
    recordedBy: "system",
  });
  await repository.updateGuardianConsent(input.guardianId, false, null);

  const refreshed = await repository.getV2Snapshot(input.schoolId);
  for (const message of refreshed.outbox.filter(
    (item) => item.guardianId === input.guardianId && item.status === "scheduled",
  )) {
    await repository.updateOutbox(message.id, {
      status: "cancelled",
      lastErrorCode: "consent_missing",
    });
  }

  await repository.appendAudit({
    schoolId: input.schoolId,
    userId: "system",
    action: "consent.withdrawn",
    entity: "guardian",
    entityId: input.guardianId,
    details: { source: "inbound" },
  });

  const allowed =
    config.productionSending
    || (input.phoneE164 !== null && config.allowedTestNumbers.includes(input.phoneE164));
  if (allowed && input.phoneE164) {
    const gateway = createWhatsAppGateway({
      adapter: config.whatsappAdapter,
      enabled: true,
      url: config.whatsappApiUrl,
      token: config.whatsappApiToken,
      phoneNumberId: config.whatsappPhoneNumberId,
    });
    await gateway.send({
      idempotencyKey: `optout-${input.providerEventId}`,
      phoneE164: input.phoneE164,
      message: OPT_OUT_CONFIRMATION_TEXT,
      schoolName: "",
    });
  }

  return { duplicate: false, optOut: true };
}
