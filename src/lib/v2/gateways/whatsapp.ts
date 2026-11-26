export interface MessageDraftV2 {
  idempotencyKey: string;
  phoneE164: string;
  message: string;
  schoolName: string;
}

export type GatewayErrorCode =
  | "temporary"
  | "invalid_number"
  | "no_whatsapp"
  | "provider_error";

export interface GatewaySendResult {
  ok: boolean;
  providerMessageId?: string;
  errorCode?: GatewayErrorCode;
  errorLabel?: string;
}

export interface WhatsAppGateway {
  readonly key: "mock" | "http";
  send(draft: MessageDraftV2): Promise<GatewaySendResult>;
  isEnabled(): boolean;
}

/** Adaptateur par défaut : aucun réseau, déduplication mémoire en complément de la clé SQL. */
export class MockWhatsAppGateway implements WhatsAppGateway {
  readonly key = "mock" as const;
  private readonly sent = new Set<string>();

  isEnabled(): boolean {
    return true;
  }

  async send(draft: MessageDraftV2): Promise<GatewaySendResult> {
    this.sent.add(draft.idempotencyKey);
    return {
      ok: true,
      providerMessageId: `mock-${draft.idempotencyKey}`,
    };
  }
}

/** Adaptateur HTTP désactivé tant que l'URL et le jeton ne sont pas fournis. */
export class HttpWhatsAppGateway implements WhatsAppGateway {
  readonly key = "http" as const;

  constructor(
    private readonly enabled: boolean,
    private readonly url: string,
    private readonly token: string,
  ) {}

  isEnabled(): boolean {
    return this.enabled && this.url.length > 0 && this.token.length > 0;
  }

  async send(draft: MessageDraftV2): Promise<GatewaySendResult> {
    if (!this.isEnabled()) {
      return {
        ok: false,
        errorCode: "provider_error",
        errorLabel: "Prestataire WhatsApp non configuré.",
      };
    }

    try {
      const response = await fetch(this.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify({
          to: draft.phoneE164,
          text: draft.message,
          idempotency_key: draft.idempotencyKey,
        }),
      });

      if (response.ok) {
        const body = (await response.json()) as { message_id?: string };
        return {
          ok: true,
          providerMessageId: body.message_id ?? `http-${draft.idempotencyKey}`,
        };
      }
      if (response.status === 400 || response.status === 404) {
        return {
          ok: false,
          errorCode: "invalid_number",
          errorLabel: "Numéro invalide ou aucun compte WhatsApp.",
        };
      }
      return {
        ok: false,
        errorCode: "temporary",
        errorLabel: "Panne temporaire du prestataire.",
      };
    } catch {
      return {
        ok: false,
        errorCode: "temporary",
        errorLabel: "Prestataire WhatsApp indisponible.",
      };
    }
  }
}

export function createWhatsAppGateway(config: {
  adapter: "mock" | "http";
  enabled: boolean;
  url: string;
  token: string;
}): WhatsAppGateway {
  if (config.adapter === "http") {
    return new HttpWhatsAppGateway(config.enabled, config.url, config.token);
  }
  return new MockWhatsAppGateway();
}
