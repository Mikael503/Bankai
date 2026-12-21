export type PaymentGatewayKey = "mock" | "http" | "fedapay";

export interface CheckoutInput {
  schoolId: string;
  invoiceId: string;
  amountXof: number;
  description?: string;
}

export interface CheckoutResult {
  ok: boolean;
  reference?: string;
  url?: string;
  error?: string;
}

export interface PaymentGateway {
  readonly key: PaymentGatewayKey;
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
}

/** Adaptateur par défaut : aucune connexion réseau, aucun paiement réel. */
export class MockPaymentGateway implements PaymentGateway {
  readonly key = "mock" as const;

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    return {
      ok: true,
      reference: `mock-${input.invoiceId}-${input.amountXof}`,
      url: "/abonnement?paid=1",
    };
  }
}

export class HttpPaymentGateway implements PaymentGateway {
  readonly key = "http" as const;

  constructor(
    private readonly url: string,
    private readonly apiKey: string,
  ) {}

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    if (!this.url || !this.apiKey) {
      return { ok: false, error: "Passerelle de paiement non configurée." };
    }
    const response = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify(input),
    });
    if (!response.ok) return { ok: false, error: "Paiement indisponible." };
    const body = (await response.json()) as { reference: string; checkout_url: string };
    return { ok: true, reference: body.reference, url: body.checkout_url };
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function httpUrl(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? value : "";
  } catch {
    return "";
  }
}

/**
 * FedaPay officiel : création d'une transaction XOF puis récupération du lien
 * de paiement. Le corps de réponse est enveloppé dans `v1/transaction`.
 */
export class FedaPayPaymentGateway implements PaymentGateway {
  readonly key = "fedapay" as const;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly callbackUrl = "",
  ) {}

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    const baseUrl = this.baseUrl.replace(/\/+$/, "");
    if (!baseUrl || !this.apiKey) {
      return { ok: false, error: "Passerelle de paiement non configurée." };
    }
    if (!Number.isInteger(input.amountXof) || input.amountXof <= 0) {
      return { ok: false, error: "Montant de paiement invalide." };
    }

    const headers = {
      "content-type": "application/json",
      accept: "application/json",
      authorization: `Bearer ${this.apiKey}`,
    };

    try {
      const created = await fetch(`${baseUrl}/transactions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          description: input.description?.trim() || "Abonnement SchoolHub",
          amount: input.amountXof,
          currency: { iso: "XOF" },
          ...(this.callbackUrl ? { callback_url: this.callbackUrl } : {}),
          custom_metadata: {
            school_id: input.schoolId,
            invoice_id: input.invoiceId,
          },
        }),
      });
      if (!created.ok) return { ok: false, error: "Paiement indisponible." };

      const createdBody = asRecord(await created.json());
      const transaction = asRecord(createdBody?.["v1/transaction"] ?? createdBody);
      const id = transaction?.id;
      const reference = typeof transaction?.reference === "string" ? transaction.reference : "";
      if ((typeof id !== "number" && typeof id !== "string") || !reference) {
        return { ok: false, error: "Réponse de paiement invalide." };
      }

      let url = httpUrl(transaction?.payment_url);
      if (!url) {
        const tokenResponse = await fetch(
          `${baseUrl}/transactions/${encodeURIComponent(String(id))}/token`,
          { method: "POST", headers, body: "{}" },
        );
        if (!tokenResponse.ok) return { ok: false, error: "Paiement indisponible." };
        const tokenBody = asRecord(await tokenResponse.json());
        url = httpUrl(tokenBody?.url);
      }
      if (!url) return { ok: false, error: "Réponse de paiement invalide." };

      return { ok: true, reference, url };
    } catch {
      return { ok: false, error: "Paiement indisponible." };
    }
  }
}

export function createPaymentGateway(config: {
  gateway: PaymentGatewayKey;
  url: string;
  apiKey: string;
  callbackUrl?: string;
}): PaymentGateway {
  if (config.gateway === "fedapay") {
    return new FedaPayPaymentGateway(config.url, config.apiKey, config.callbackUrl ?? "");
  }
  if (config.gateway === "http") return new HttpPaymentGateway(config.url, config.apiKey);
  return new MockPaymentGateway();
}
