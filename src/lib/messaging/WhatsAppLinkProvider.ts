import { whatsappUrl } from "@/lib/domain/reminders";
import type { MessageProvider, OpenResult } from "./MessageProvider";

export class WhatsAppLinkProvider implements MessageProvider {
  readonly key = "whatsapp_link" as const;

  constructor(private readonly enabled: boolean) {}

  isEnabled(): boolean {
    return this.enabled;
  }

  open({ phoneE164, message }: { phoneE164: string | null; message: string }): OpenResult {
    if (!this.enabled) {
      return { ok: false, reason: "Ouverture de WhatsApp désactivée en mode démo (données fictives)." };
    }
    if (!phoneE164) {
      return { ok: false, reason: "Numéro invalide ou consentement manquant." };
    }
    return { ok: true, url: whatsappUrl(phoneE164, message) };
  }
}
