import type { TrialEmailType } from "./types";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  type: TrialEmailType;
}

export type EmailSendResult =
  | { ok: true; messageId: string }
  | { ok: false; error: string };

export interface EmailProvider {
  key: "mock" | "brevo";
  send(message: EmailMessage): Promise<EmailSendResult>;
}

export interface EmailEnv {
  BREVO_API_KEY?: string;
  EMAIL_FROM?: string;
  APP_URL?: string;
}

/**
 * Adaptateur console utilisé par défaut en développement et en test.
 * Il n'écrit ni destinataire ni contenu : seulement le type et le sujet.
 */
function createMockEmailProvider(): EmailProvider {
  return {
    key: "mock",
    async send(message) {
      console.log(`[email:mock] ${message.type} — ${message.subject}`);
      return { ok: true, messageId: `mock-${message.type}-${Date.now()}` };
    },
  };
}

/** Extrait un expéditeur `Nom <email>` ou une adresse seule. */
function parseSender(from: string): { email: string; name?: string } {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  if (match && match[2]) {
    const name = match[1].trim();
    const email = match[2].trim();
    return name ? { name, email } : { email };
  }
  return { email: from.trim() };
}

/** Appel HTTP direct à Brevo : aucune dépendance ajoutée. */
function createBrevoEmailProvider(apiKey: string, from: string): EmailProvider {
  const sender = parseSender(from);
  return {
    key: "brevo",
    async send(message) {
      try {
        const response = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            "api-key": apiKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            sender,
            to: [{ email: message.to }],
            subject: message.subject,
            htmlContent: message.html,
            textContent: message.text,
          }),
        });
        if (!response.ok) {
          return { ok: false, error: `Brevo a répondu ${response.status}.` };
        }
        const data = (await response.json().catch(() => ({}))) as { messageId?: string };
        return { ok: true, messageId: data.messageId ?? `brevo-${Date.now()}` };
      } catch {
        return { ok: false, error: "Envoi Brevo indisponible." };
      }
    },
  };
}

/** Fournisseur réel seulement si la clé et l'expéditeur sont configurés. */
export function createEmailProvider(
  env: EmailEnv = process.env as EmailEnv,
): EmailProvider {
  const key = env.BREVO_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  if (!key || !from) return createMockEmailProvider();
  return createBrevoEmailProvider(key, from);
}
