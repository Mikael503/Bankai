export interface MessageDraft {
  phoneE164: string | null;
  message: string;
}

export interface OpenResult {
  ok: boolean;
  url?: string;
  reason?: string;
}

/** Interface volontairement limitée à l'ouverture d'un canal : aucun envoi automatique en V1. */
export interface MessageProvider {
  readonly key: "whatsapp_link";
  open(draft: MessageDraft): OpenResult;
  isEnabled(): boolean;
}
