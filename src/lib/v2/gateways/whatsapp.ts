export interface MessageTemplateDraft {
  name: string;
  language: string;
  /** Valeurs des variables du corps, dans l'ordre du modèle Meta. */
  bodyParameters: string[];
}

export interface MessageDraftV2 {
  idempotencyKey: string;
  phoneE164: string;
  message: string;
  schoolName: string;
  /** Renseigné quand le message doit partir comme modèle approuvé (Meta Cloud API). */
  template?: MessageTemplateDraft;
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
  readonly key: "mock" | "http" | "meta";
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

interface MetaErrorPayload {
  code?: number;
  error_subcode?: number;
}

/** Traduction des codes d'erreur officiels Cloud API en codes internes. */
export function mapMetaError(
  status: number,
  error: MetaErrorPayload | undefined,
): GatewaySendResult {
  const code = error?.code ?? 0;
  if (code === 131026) {
    return {
      ok: false,
      errorCode: "no_whatsapp",
      errorLabel: "Le numéro n'a pas WhatsApp ou ne peut pas recevoir de message.",
    };
  }
  if (code === 131009 || code === 131031) {
    return {
      ok: false,
      errorCode: "invalid_number",
      errorLabel: "Numéro invalide.",
    };
  }
  if (
    status === 429
    || status >= 500
    || code === 4
    || code === 17
    || code === 32
    || code === 613
    || code === 80007
    || code === 130429
    || code === 131056
  ) {
    return {
      ok: false,
      errorCode: "temporary",
      errorLabel: "Panne temporaire du prestataire.",
    };
  }
  return {
    ok: false,
    errorCode: "provider_error",
    errorLabel: "Message refusé par WhatsApp (modèle, jeton ou paramètre).",
  };
}

/**
 * Adaptateur officiel Meta Cloud API (WhatsApp Business).
 * Envoie un modèle approuvé s'il est fourni, sinon un texte libre
 * (autorisé uniquement dans la fenêtre de service de 24 h).
 */
export class MetaCloudWhatsAppGateway implements WhatsAppGateway {
  readonly key = "meta" as const;
  private readonly baseUrl: string;

  constructor(
    private readonly enabled: boolean,
    private readonly phoneNumberId: string,
    private readonly token: string,
    private readonly apiVersion = "v25.0",
    baseUrl = "https://graph.facebook.com",
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  isEnabled(): boolean {
    return this.enabled && this.phoneNumberId.length > 0 && this.token.length > 0;
  }

  async send(draft: MessageDraftV2): Promise<GatewaySendResult> {
    if (!this.isEnabled()) {
      return {
        ok: false,
        errorCode: "provider_error",
        errorLabel: "Prestataire WhatsApp non configuré.",
      };
    }

    const to = draft.phoneE164.replace(/\D/g, "");
    if (to.length < 8) {
      return {
        ok: false,
        errorCode: "invalid_number",
        errorLabel: "Numéro invalide.",
      };
    }

    const payload = draft.template
      ? {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "template",
          template: {
            name: draft.template.name,
            language: { code: draft.template.language },
            components:
              draft.template.bodyParameters.length > 0
                ? [
                    {
                      type: "body",
                      parameters: draft.template.bodyParameters.map((text) => ({
                        type: "text",
                        text,
                      })),
                    },
                  ]
                : [],
          },
        }
      : {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "text",
          text: { preview_url: false, body: draft.message },
        };

    try {
      const response = await fetch(
        `${this.baseUrl}/${this.apiVersion}/${this.phoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${this.token}`,
          },
          body: JSON.stringify(payload),
        },
      );

      const body = (await response.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: MetaErrorPayload;
      };

      if (response.ok) {
        const id = body.messages?.[0]?.id;
        return {
          ok: true,
          providerMessageId:
            typeof id === "string" && id.length > 0 ? id : `meta-${draft.idempotencyKey}`,
        };
      }
      return mapMetaError(response.status, body.error);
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
  adapter: "mock" | "http" | "meta";
  enabled: boolean;
  url: string;
  token: string;
  phoneNumberId?: string;
  apiVersion?: string;
}): WhatsAppGateway {
  if (config.adapter === "meta") {
    return new MetaCloudWhatsAppGateway(
      config.enabled,
      config.phoneNumberId ?? "",
      config.token,
      config.apiVersion,
      config.url || undefined,
    );
  }
  if (config.adapter === "http") {
    return new HttpWhatsAppGateway(config.enabled, config.url, config.token);
  }
  return new MockWhatsAppGateway();
}
