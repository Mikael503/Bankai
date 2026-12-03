import { logStructured } from "@/lib/logger";
import { createEmailProvider } from "@/lib/v2/email-provider";
import { buildEmailTemplate } from "@/lib/v2/email-templates";
import type { TrialEmailType, V2Repository } from "@/lib/v2/types";

export interface SendTrialEmailInput {
  repository: V2Repository;
  schoolId: string;
  schoolName: string;
  directorName?: string | null;
  recipient: string;
  trialEndsAt?: string | null;
  type: TrialEmailType;
  appUrl?: string;
  retentionDays?: number;
}

/**
 * Envoi idempotent d'un e-mail d'essai. La réservation `email_log` précède
 * l'envoi : deux passages simultanés ne peuvent pas envoyer deux fois. En cas
 * d'échec du fournisseur, la réservation est libérée pour une nouvelle tentative.
 */
export async function sendTrialEmail(input: SendTrialEmailInput): Promise<boolean> {
  if (!input.recipient) return false;

  const claimed = await input.repository.claimEmail(input.schoolId, input.type);
  if (!claimed) return false;

  const template = buildEmailTemplate(input.type, {
    schoolName: input.schoolName,
    directorName: input.directorName,
    trialEndsAt: input.trialEndsAt,
    appUrl: input.appUrl ?? process.env.APP_URL ?? "http://localhost:3000",
    retentionDays: input.retentionDays,
  });

  const provider = createEmailProvider();
  const result = await provider.send({
    to: input.recipient,
    subject: template.subject,
    html: template.html,
    text: template.text,
    type: input.type,
  });

  if (!result.ok) {
    await input.repository.releaseEmailClaim(input.schoolId, input.type);
    logStructured("error", "email.send.failed", {
      schoolId: input.schoolId,
      type: input.type,
      provider: provider.key,
    });
    return false;
  }

  await input.repository.markEmailSent(input.schoolId, input.type, result.messageId);
  logStructured("info", "email.sent", {
    schoolId: input.schoolId,
    type: input.type,
    provider: provider.key,
  });
  return true;
}
